export interface ThalFamily {
  family_id: string; family_name: string; display_name?:string|null; contact_name: string; mobile: string;
  alternate_mobile: string | null; active: boolean; effective_from: string;
}
export type ThalMeal = 'morning' | 'evening';
export type ThalOffering = ThalMeal | 'both';
export interface ThalParty {name:string;display_name?:string|null;mobile:string|null;family_id?:string;contact?:string;alternate_mobile?:string|null}
export interface ThalAssignment extends ThalParty {family_id:string;contact:string;mobile:string;alternate_mobile:string|null}
export interface ThalMealOverride extends ThalParty {kind:'replacement'|'recorded'}
export interface ThalDay {
  date: string;
  assigned: ThalAssignment|null;
  planned: ThalAssignment|null;
  morning_replacement:ThalMealOverride|null;
  evening_replacement:ThalMealOverride|null;
  can_replace:boolean; my_turn:boolean;
}
export interface ThalSummary {today:string;previous:ThalDay;current:ThalDay;next:ThalDay}
export interface ThalData extends ThalSummary {
  month:string;can_manage:boolean;is_owner:boolean;fresh_owner:boolean;days:ThalDay[];
  families?:ThalFamily[];slots?:{day:number;family_id:string|null}[];
  links?:{family_id:string;member_id:string;full_name:string}[];
}
export interface ThalHistory {
  entries:{change_id:number;actor_member_id:string;actor_name?:string|null;action:string;family_id:string|null;day_of_month:number|null;thal_date:string|null;target_member_id:string|null;target_name?:string|null;changed_at:string;offering:ThalOffering|null}[];
  total:number;
}
