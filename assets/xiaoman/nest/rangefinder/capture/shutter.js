// Physical press, half-press lock and release share one focus timer.
// The exposure itself stays in the capture session for cancellation on exit.
export function shutter({state,panel,studio,sound,reduced,live,resume,ready,prepare,
                         expose,abort,show,draw,hint,queue}) {
  let source,started,focusTimer,pressTimer,pending=false;
  function clear(){
    clearTimeout(focusTimer);
    clearTimeout(pressTimer);
    pending=false;
    source=null;
  }
  function focus(manual=false) {
    clearTimeout(focusTimer);
    state.focus = panel.dataset.focus = 'seek';
    state.seeking=performance.now();
    studio.focus(manual);
    draw();
    focusTimer = setTimeout(()=>{
      state.focus = panel.dataset.focus = 'locked';
      sound.play('focus');
      show();
      if (pending) expose();
      else if (!state.down) focusTimer = setTimeout(()=>{
        state.focus=null;
        delete panel.dataset.focus;
        show();
      },760);
    },reduced.matches?30:studio.view.plane===1?66:92);
  }
  function begin(input) {
    if (!live()) { resume(); return; }
    if (source || pending || !ready()) return;
    prepare();
    sound.arm();
    source = input;
    started = performance.now();
    state.down = true;
    if (state.focus==='locked') { clearTimeout(focusTimer); show(); }
    else focus();
    studio.lock(ready().exposure);
    queue();
    if (input==='pointer') pressTimer = setTimeout(()=>hint('Slide down to shoot'),340);
  }
  function fire() {
    if (!live() || !state.down || pending) return;
    pending = true;
    if (state.focus==='locked') expose();
  }
  function release(input,tap) {
    if (source!==input) return;
    clearTimeout(pressTimer);
    if (pending) return;
    if (tap && input!=='f' && performance.now()-started<260) fire();
    else abort(false);
  }
  return {focus,begin,fire,release,clear,get source(){return source},get pending(){return pending}};
}
