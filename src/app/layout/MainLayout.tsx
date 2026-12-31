import {Outlet} from 'react-router-dom';
import {TopBar} from './TopBar';
import {BottomNavigationBar} from './BottomNavigationBar';
export function MainLayout(){
 return <div className="flex flex-1 flex-col min-w-0">
  <TopBar/>
  <div className="ssm-shell">
   <BottomNavigationBar/>
   <div className="ssm-page min-w-0"><Outlet/></div>
  </div>
 </div>;
}
