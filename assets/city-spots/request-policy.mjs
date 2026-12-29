// AMap returns strings for some services, but location errors use message
// and originMessage. Keep provider details (including coordinates) out of UI.
export function unavailable(message) {
  return Object.assign(new Error(message), { name: "MapServiceError" });
}

export function providerError(data) {
  const reason = [data?.infocode, data?.info, data?.code, data?.message, data?.originMessage, data]
    .filter(value => typeof value === "string" || typeof value === "number").join(" ");
  if (/INVALID_USER_DOMAIN|INVALID_USER_KEY|USERKEY_PLAT_NOMATCH|\b(10001|10006|10009)\b/i.test(reason)) {
    return unavailable("当前域名未获地图服务授权。");
  }
  if (/PERMISSION[ _-]?DENIED|denied|拒绝|未授权|无定位权限/i.test(reason)) {
    return unavailable("未获定位权限，请搜索地点或在地图上选点。");
  }
  if (/GEOLOCATION|POSITION_UNAVAILABLE|定位失败/i.test(reason)) {
    return unavailable("定位不可用，请搜索地点或在地图上选点。");
  }
  // Only a per-second throttle can be retried after a short pause. Domain,
  // daily, per-IP and minute-long limits must not be retried automatically.
  const retryable = /QPS_HAS_EXCEEDED|GATEWAY_TIMEOUT|\b(10014|10015|10019|10020|10021)\b/i.test(reason);
  if (retryable || /LIMIT|QUOTA|FREQUENT|\b(10003|10004|10010|10029)\b/i.test(reason)) {
    return Object.assign(unavailable("地图查询受限，请稍后重试。"), {code: "RATE_LIMIT", retryable});
  }
  return unavailable("地图服务暂不可用，请稍后重试。");
}

function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, Math.ceil(ms));
    function abort() {
      clearTimeout(timer);
      reject(new DOMException("请求已取消", "AbortError"));
    }
    signal?.addEventListener("abort", abort, {once:true});
  });
}

// Pace real service calls after plugin loading, including retries and requests
// from other modes. Cache hits bypass this gate. Waiting callers recheck the
// same deadline so they cannot all fire when a background tab wakes up.
export function createRouteGate(now = () => performance.now(), sleep = pause) {
  const services = new Map();
  return async function run(mode, signal, query) {
    if (!services.has(mode)) services.set(mode, { next: 0, slowUntil: 0 });
    const service = services.get(mode);
    for (let attempt = 0; ; attempt++) {
      signal?.throwIfAborted();
      while (service.next > now()) {
        await sleep(service.next - now(), signal);
        signal?.throwIfAborted();
      }
      // The Plan and comparison queues already pace ordinary directions.
      const gap = now() < service.slowUntil ? 1100 : mode === "transit" ? 600 : 0;
      service.next = now() + gap;
      try {
        return await query();
      } catch (error) {
        if (error.code !== "RATE_LIMIT" || !error.retryable) throw error;
        service.next = now() + 1400;
        service.slowUntil = now() + 60000;
        if (attempt > 0) throw error;
      }
    }
  };
}
