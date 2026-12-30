import {createBrowserRouter,RouterProvider} from 'react-router-dom';
import {AppProviders} from '@app/providers/AppProviders';
import {AppRouter} from '@app/router/AppRouter';
import {NavigationEffects} from '@app/navigation/NavigationEffects';
import {ErrorBoundary} from '@app/ErrorBoundary';
import {env} from '@config/env';

function Application(){
 return <AppProviders><ErrorBoundary><NavigationEffects/><AppRouter/></ErrorBoundary></AppProviders>;
}
const router=createBrowserRouter([{path:'*',element:<Application/>}],{basename:env.basePath==='/'?undefined:env.basePath});
export default function App(){return <RouterProvider router={router}/>;}
