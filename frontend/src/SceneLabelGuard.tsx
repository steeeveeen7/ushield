import {useFrame, useThree} from '@react-three/fiber';
import {useEffect,useRef} from 'react';
import {overlapsPanel,placeLabel} from './labelPlacement';
export {overlapsPanel} from './labelPlacement';

// Keep projected labels anchored to the model, hiding them while they enter UI space.
export default function SceneLabelGuard() {
  const {gl} = useThree();
  const lastCheck = useRef(-1);
  useEffect(()=>{
    const root=gl.domElement.closest<HTMLElement>('.mission-control');
    root?.removeAttribute('data-spillback-visible');
    return ()=>root?.removeAttribute('data-spillback-visible');
  },[gl]);
  useFrame(({clock}) => {
    if (clock.elapsedTime - lastCheck.current < .05) return;
    lastCheck.current = clock.elapsedTime;
    const root = gl.domElement.closest('.mission-control');
    if (!root) return;
    const surface = gl.domElement.getBoundingClientRect();
    const panels = [...root.querySelectorAll('.hud-left,.hud-right,.mission-heading,.mission-tools,.demo-popover,.camera-dock,.mission-bottom,.world-footer,.incident-notification,.incident-workspace'),
      ...document.querySelectorAll('.immersive-app .topbar,.immersive-app .rail')]
      .map(node => node.getBoundingClientRect()).filter(box => box.width && box.height);
    // Read all bounds before changing styles to avoid repeated layout work.
    const labels = [...root.querySelectorAll<HTMLElement>('[data-scene-label]')].map(node => {
      const rect = node.getBoundingClientRect();
      const x=Number(node.dataset.avoidX||0),y=Number(node.dataset.avoidY||0);
      const box={left:rect.left-x,right:rect.right-x,top:rect.top-y,bottom:rect.bottom-y};
      const outside = box.left < surface.left + 8 || box.right > surface.right - 8
        || box.top < surface.top + 8 || box.bottom > surface.bottom - 8;
      return {node,box,hidden: outside || panels.some(panel => overlapsPanel(box, panel))};
    });
    const occupied=labels.filter(label=>!label.hidden&&!label.node.hasAttribute('data-scene-priority')).map(label=>label.box);
    let spillbackVisible=false;
    labels.forEach(({node,box,hidden}) => {
      if(node.hasAttribute('data-scene-priority')){
        const offset=box.right>box.left&&box.bottom>box.top?placeLabel(box,surface,[...panels,...occupied]):undefined;
        node.dataset.avoidX=String(offset?.x||0);
        node.dataset.avoidY=String(offset?.y||0);
        node.style.translate=`${offset?.x||0}px ${offset?.y||0}px`;
        hidden=!offset;
        spillbackVisible=!hidden;
      }
      node.style.visibility = hidden ? 'hidden' : 'visible';
    });
    // The queue metric is the persistent fallback, including when Html's own
    // camera culling, an unavailable canvas, or crowded panels hide the tag.
    root.setAttribute('data-spillback-visible',String(spillbackVisible));
  });
  return null;
}
