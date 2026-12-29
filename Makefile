HUGO ?= $(if $(wildcard .cache/tools/hugo),.cache/tools/hugo,hugo)
ifneq ($(wildcard .cache/tools/browsers),)
export PLAYWRIGHT_BROWSERS_PATH ?= $(CURDIR)/.cache/tools/browsers
endif
PYTHON ?= python3
NODE ?= node
# Leave empty to use config.toml; hosting providers may override the base URL.
BASE_URL ?=
BUILD_DIR ?= public
PORT ?= 1313
ENV ?= production
DRAFTS ?= true

ifneq ($(strip $(BASE_URL)),)
BASE_URL_FLAG = --baseURL "$(BASE_URL)"
VERIFY_URL_FLAG = --base-url "$(BASE_URL)"
endif

ifeq ($(DRAFTS),true)
DRAFT_FLAGS = --buildDrafts --buildFuture --buildExpired
endif

.PHONY: build-xiaoman check-xiaoman-assets studio test-xiaoman verify-xiaoman browser-xiaoman compare-xiaoman test-nest index-comments
.PHONY: check-publish clean-audit check-budget check-content audit-assets help check doctor demo init template verify-template release-check build verify test ui ui-update serve preview clean publish deploy

help:
	@echo "Available targets:"
	@echo "  make check-publish Review files and verify changed artwork without staging."
	@echo "  make clean-audit   Preview old local reports only. Never removes files."
	@echo "  make check-budget  Check an existing production build without a GPU."
	@echo "  make doctor   Diagnose this site in a temporary build."
	@echo "  make check    Check the Hugo Extended version against .hugo-version."
	@echo "  make build    Render the production site into $(BUILD_DIR)."
	@echo "  make index-comments  Refresh the optional GitHub discussion index."
	@echo "  make verify   Build and check local links, resources, and critical pages."
	@echo "  make check-content  Build and check article images, links and paper resources online."
	@echo "  make audit-assets  Check generated assets and report media candidates."
	@echo "  make test     Run all Python and JavaScript unit tests."
	@echo "  make studio   Preview Xiaoman at http://127.0.0.1:$(PORT)/xiaoman-studio/"
	@echo "  make build-xiaoman   Rebuild Xiaoman and camera assets."
	@echo "  make check-xiaoman-assets  Verify the generated models and renderers."
	@echo "  make compare-xiaoman  Check the 3D model against a running local Studio server."
	@echo "  make test-nest       Test the 3D room against a running Studio server."
	@echo "  make test-xiaoman    Run the companion unit tests."
	@echo "  make verify-xiaoman  Build and check the companion with Playwright."
	@echo "  make ui       Compare browser screenshots (make ui-update sets references)."
	@echo "  make demo     Preview the standalone Qinglan starter."
	@echo "  make init SITE=../my-site  Create a starter (optional NAME, BASE_URL, CITY, COUNTRY)."
	@echo "  make template Export dist/qinglan.zip and its SHA-256 checksum."
	@echo "  make verify-template  Build and test the exported starter."
	@echo "  make release-check    Rehearse a release locally without publishing."
	@echo "  make serve    Run the Hugo live-reload server."
	@echo "  make preview  Build drafts and future-dated posts for review."
	@echo "  make clean    Remove generated output and the build lock."
	@echo "  make publish  Commit and push source changes; CI builds and deploys."
	@echo "  make deploy   Verify locally, then publish source changes."

check:
	@sh scripts/site/check-hugo.sh "$(HUGO)"

doctor:
	"$(PYTHON)" scripts/site/doctor.py --hugo "$(HUGO)" \
		--frameless features/city-spots/index.html --frameless features/search/index.html \
		--frameless features/seasons/index.html --frameless nest/index.html --frameless nest/cascade/index.html

index-comments:
	"$(NODE)" scripts/site/comments-index.mjs

# Offline builds, forks and PRs never require credentials or contact GitHub.
ifeq ($(VERCEL_ENV),production)
build: index-comments
endif
build: check
	"$(HUGO)" --gc --minify --cleanDestinationDir --printPathWarnings --panicOnWarning \
		--environment "$(ENV)" --destination "$(BUILD_DIR)" $(BASE_URL_FLAG)

check-publish:
	"$(PYTHON)" -m scripts.site.publication

clean-audit:
	"$(PYTHON)" -m scripts.site.audit_space

check-budget:
	"$(NODE)" scripts/site/check-budget.mjs "$(BUILD_DIR)"

audit-assets:
	"$(PYTHON)" -m scripts.site.audit_assets

verify: build audit-assets
	"$(PYTHON)" -m scripts.site.check_site "$(BUILD_DIR)" $(VERIFY_URL_FLAG)
	@$(MAKE) check-budget

check-content: build
	"$(PYTHON)" -m scripts.site.check_content_links "$(BUILD_DIR)" $(VERIFY_URL_FLAG) $(CONTENT_FLAGS)

test:
	"$(PYTHON)" -m unittest discover -s tests -p 'test_*.py'
	"$(NODE)" --test tests/*/*.test.mjs tests/xiaoman/unit/*.test.mjs

test-xiaoman:
	"$(NODE)" --test tests/xiaoman/unit/*.test.mjs

build-xiaoman:
	npm --prefix scripts/xiaoman run build

check-xiaoman-assets:
	npm --prefix scripts/xiaoman run check

# Requires WebGL 2, Playwright and a running local server on PORT.
test-nest:
	XIAOMAN_PORT="$(PORT)" "$(NODE)" tests/xiaoman/browser/cascade.mjs

compare-xiaoman:
	"$(NODE)" tests/xiaoman/model/check-site.mjs
	XIAOMAN_PORT="$(PORT)" "$(NODE)" tests/xiaoman/browser/model.mjs

studio: check
	@echo "Xiaoman comparison: http://127.0.0.1:$(PORT)/xiaoman-compare/"
	@echo "Xiaoman’s Nest: http://127.0.0.1:$(PORT)/nest/"
	@echo "Xiaoman Studio: http://127.0.0.1:$(PORT)/xiaoman-studio/"
	HUGO_PARAMS_COMPANION_ENABLED=true "$(HUGO)" server --bind 127.0.0.1 --port "$(PORT)" \
		--disableFastRender --noHTTPCache --renderToMemory

verify-xiaoman: export HUGO_PARAMS_COMPANION_ENABLED := true
verify-xiaoman: test-xiaoman build
	@$(MAKE) browser-xiaoman

# Run local browser checks against a temporary server and a production build.
browser-xiaoman: check
	@set -eu; \
	export XIAOMAN_PORT="$(PORT)" HUGO_PARAMS_COMPANION_ENABLED=true; \
	"$(HUGO)" server --bind 127.0.0.1 --port "$(PORT)" --renderToMemory --disableLiveReload --watch=false & \
	server=$$!; \
	trap 'kill "$$server" 2>/dev/null || true; wait "$$server" 2>/dev/null || true' EXIT; \
	trap 'exit 1' HUP INT TERM; \
	curl -fsS --retry 10 --retry-delay 1 --retry-connrefused "http://127.0.0.1:$(PORT)/xiaoman-studio/" -o /dev/null; \
	kill -0 "$$server"; \
	"$(NODE)" tests/xiaoman/browser/check-studio.mjs "$(BUILD_DIR)"; \
	"$(NODE)" tests/xiaoman/browser/check.mjs; \
	for engine in $(EXTRA_BROWSERS); do \
		UI_CHANNEL= UI_BROWSER="$$engine" "$(NODE)" tests/xiaoman/browser/check.mjs; \
	done

# Optional, requires Playwright and the selected browser.
ui ui-update: build
	"$(NODE)" tests/ui/check.mjs "$(BUILD_DIR)" $(if $(filter ui-update,$@),--update)

demo: check
	"$(HUGO)" server --source starter --themesDir "$(CURDIR)/themes" --bind 127.0.0.1 --port "$(PORT)"

# Pass names and URLs as data, including spaces and quotes.
init: export QINGLAN_NAME := $(if $(filter command line,$(origin NAME)),$(value NAME))
init:
	"$(PYTHON)" scripts/template/export_template.py --init "$${SITE:-../my-site}" \
		--name="$$QINGLAN_NAME" --base-url="$$BASE_URL" \
		--city="$$CITY" --country="$$COUNTRY"

template:
	"$(PYTHON)" scripts/template/export_template.py

verify-template: check
	"$(PYTHON)" scripts/template/export_template.py --verify --hugo "$(HUGO)"

release-check: test verify verify-template
	"$(PYTHON)" scripts/template/release_notes.py

serve: check
	"$(HUGO)" server $(DRAFT_FLAGS) --bind 0.0.0.0 --port "$(PORT)"

preview: check
	"$(HUGO)" --environment staging $(BASE_URL_FLAG) $(DRAFT_FLAGS) \
		--destination "$(BUILD_DIR)" --printPathWarnings --panicOnWarning

clean:
	rm -rf -- "$(BUILD_DIR)"
	rm -f .hugo_build.lock

publish:
	@sh ./update.sh

deploy: verify
	@$(MAKE) publish
