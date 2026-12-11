'use server';
import {staffContext} from './bus';
import {pagePermissions} from './navigation-access';
import {runAction} from './action-result';
import {RequestError,failureMessage} from './request-error';
export async function checkNavigation(path:string){
  return runAction(async()=>{
    if(path==='/login'||path==='/change-password')return;
    const staff=await staffContext();
    for(const permission of pagePermissions(path))if(!staff.permissions.includes(permission))
      throw new RequestError(403,failureMessage(403,permission));
  });
}
