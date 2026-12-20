export function createBurstHold(setActive){
  let active=false,pointerId=null,key=null
  const notify=value=>{if(active===value)return;active=value;setActive(value)}
  function cancel(){pointerId=null;key=null;notify(false)}
  function pointerDown(event){if(event.button!==0||active)return;event.preventDefault();event.stopPropagation();pointerId=event.pointerId;try{event.currentTarget.setPointerCapture(pointerId)}catch{}notify(true)}
  function pointerUp(event){if(pointerId!==event.pointerId)return;event.preventDefault();event.stopPropagation();cancel()}
  function pointerLeave(){cancel()}
  function keyDown(event){if(![' ','Enter'].includes(event.key)||event.repeat||active)return;event.preventDefault();key=event.key;notify(true)}
  function keyUp(event){if(!key||key!==event.key)return;event.preventDefault();cancel()}
  return {pointerDown,pointerUp,pointerLeave,keyDown,keyUp,cancel}
}

export function createPointerBurstHold(setActive,{delay=260,setTimer=setTimeout,clearTimer=clearTimeout}={}){
  let active=false,pointerId=null,timer=null,longPressed=false,armed=false,token=0
  function stopTimer(){if(timer!==null){clearTimer(timer);timer=null}}
  function cancel(){token++;stopTimer();pointerId=null;armed=false;longPressed=false;if(active){active=false;setActive(false)}}
  function down(event){if(event.button!==0||pointerId!==null)return false;pointerId=event.pointerId;armed=true;longPressed=false;const current=++token;timer=setTimer(()=>{timer=null;if(current===token&&pointerId!==null&&armed&&!active){active=true;longPressed=true;setActive(true)}},delay);return true}
  function move(){return false}
  function up(event){if(pointerId!==event.pointerId)return false;token++;stopTimer();const held=longPressed;pointerId=null;armed=false;longPressed=false;if(held&&active){active=false;setActive(false)}return held}
  return {down,move,up,cancel,isActive:()=>active}
}
