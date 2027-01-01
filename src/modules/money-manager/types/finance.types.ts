export type FinanceKind='opening'|'income'|'expense'|'daanpeti';
export type FinanceCategory='opening'|'donation'|'other_income'|'puja'|'festival'|'utilities'|'maintenance'|'food'|'supplies'|'other_expense'|'daanpeti';
export interface FinanceEntry {
 entry_id:string;entry_no:number;kind:FinanceKind;entry_date:string;amount_paise:number;category:FinanceCategory;
 donor_name:string|null;people_present:string|null;notes:string|null;revision:number;voided:boolean;has_receipt:boolean;
 created_by:string;updated_by:string;created_by_name?:string;updated_by_name?:string;created_at:string;updated_at:string;
}
export interface FinanceTotals {
 initialized:boolean;opening_date:string|null;opening_amount:number;before_balance:number;period_opening:number;
 income:number;daanpeti:number;expenses:number;closing_balance:number;count:number;
}
export interface FinanceSummary {today:string;totals:FinanceTotals}
export interface FinanceData extends FinanceSummary {all_time:FinanceTotals;entries:FinanceEntry[];total:number;from:string|null;to:string|null}
export interface FinanceHistoryItem {
 change_id:number;entry_id:string;revision:number;action:'create'|'correct'|'void'|'receipt';actor_member_id:string;actor_name?:string|null;
 reason:string|null;changed_at:string;before:FinanceEntry|null;after:FinanceEntry;
}
export interface FinanceHistory {entries:FinanceHistoryItem[];total:number}
