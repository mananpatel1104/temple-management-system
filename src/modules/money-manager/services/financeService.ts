import { functionsClient } from '@shared/lib/functionsClient';
import type { FinanceData,FinanceEntry,FinanceHistory,FinanceSummary } from '../types/finance.types';
export const financeService={
 summary:(token:string)=>functionsClient.post<FinanceSummary>('finance',{action:'summary'},token),
 read:(token:string,from:string|null,to:string|null,offset:number)=>functionsClient.post<FinanceData>('finance',{action:'read',from,to,offset},token),
 report:(token:string,from:string|null,to:string|null)=>functionsClient.post<FinanceData>('finance',{action:'report',from,to},token),
 history:(token:string,offset:number,entryId?:string)=>functionsClient.post<FinanceHistory>('finance',{action:'history',offset,entryId:entryId??null},token),
 write:(token:string,input:Record<string,unknown>)=>functionsClient.post<{entry:FinanceEntry;changed:boolean}>('finance',input,token),
 receipt:(token:string,entryId:string,revision:number)=>functionsClient.post<{image:string;mime:string}>('finance',{action:'receipt_get',entryId,revision},token),
};
