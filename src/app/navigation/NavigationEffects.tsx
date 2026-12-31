import {useEffect,useLayoutEffect} from 'react';
import {useBlocker,useLocation,useNavigate,useNavigationType} from 'react-router-dom';
import {useLanguage} from '@app/providers/LanguageProvider';
import {backDecision} from './navigationModel';

// Volatile, document-local history information only. Never store private record data.
const visited=new Map<number,{path:string;search:string}>();
const scrollPositions=new Map<string,number>();
function index(){const n=window.history.state?.idx;return typeof n==='number'&&n>=0?n:null;}
// eslint-disable-next-line react-refresh/only-export-components
export function useStackBack(){
 const navigate=useNavigate(),location=useLocation();
 return ()=>{
  const current=index();
  const previous=current!==null&&current>0?visited.get(current-1):undefined;
  const decision=backDecision(location.pathname,location.search,previous);
  if(decision.pop)navigate(-1);else navigate(decision.target,{replace:true});
 };
}
const hasDraft=()=>!!document.querySelector('form[data-unsaved="true"]');
export function NavigationEffects(){
 const {t}=useLanguage();
 const location=useLocation(),type=useNavigationType();
 const blocker=useBlocker(({currentLocation,nextLocation})=>hasDraft()&&(currentLocation.pathname!==nextLocation.pathname||currentLocation.search!==nextLocation.search));
 useEffect(()=>{
  if(blocker.state==='blocked'){
   if(window.confirm(t('ui.discard')))blocker.proceed();else blocker.reset();
  }
 },[blocker,t]);
 useEffect(()=>{
  const mark=(e:Event)=>{if(e.target instanceof Element){const form=e.target.closest('form[data-protect-draft]');if(form)form.setAttribute('data-unsaved','true');}};
  const before=(e:BeforeUnloadEvent)=>{if(hasDraft()){e.preventDefault();e.returnValue='';}};
  document.addEventListener('input',mark,true);document.addEventListener('change',mark,true);window.addEventListener('beforeunload',before);
  return()=>{document.removeEventListener('input',mark,true);document.removeEventListener('change',mark,true);window.removeEventListener('beforeunload',before);};
 },[]);
 useLayoutEffect(()=>{
  const current=index();
  if(current!==null){if(type==='PUSH')for(const i of visited.keys())if(i>=current)visited.delete(i);visited.set(current,{path:location.pathname,search:location.pathname==='/register'?'':location.search});}
  const previous=window.history.scrollRestoration;window.history.scrollRestoration='manual';
  const y=type==='POP'?(scrollPositions.get(location.key)??0):type==='REPLACE'&&location.search?window.scrollY:0;
  let restoring=true;
  const save=()=>{if(!restoring){scrollPositions.set(location.key,window.scrollY);if(scrollPositions.size>100)scrollPositions.delete(scrollPositions.keys().next().value!);}};
  const restore=()=>{if(!restoring)return;window.scrollTo(0,y);if(window.scrollY>=y-2){restoring=false;save();}};
  const cancel=()=>{restoring=false;save();};
  const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(restore):null;observer?.observe(document.body);restore();
  const timer=window.setTimeout(cancel,2000);
  window.addEventListener('scroll',save,{passive:true});window.addEventListener('wheel',cancel,{passive:true});window.addEventListener('touchstart',cancel,{passive:true});
  return()=>{clearTimeout(timer);observer?.disconnect();window.removeEventListener('scroll',save);window.removeEventListener('wheel',cancel);window.removeEventListener('touchstart',cancel);window.history.scrollRestoration=previous;};
 },[location.key,location.pathname,location.search,type]);
 return null;
}
