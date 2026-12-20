export type Meal = '早餐' | '午餐' | '下午茶' | '晚餐' | '宵夜';
export const MEALS: Meal[] = ['早餐', '午餐', '下午茶', '晚餐', '宵夜'];

export interface Item {
  id: string;
  time?: string; // "HH:MM"
  meal?: Meal;
  title: string;
  place?: string; // 店名、地址或地圖連結，地圖按鈕優先用它
  note?: string;
  wishId?: string; // set when scheduled from the backup list
}

export interface Day {
  id: string;
  date?: string; // "YYYY-MM-DD"
  label: string; // "DAY1"
  items: Item[];
}

export interface Wish {
  id: string;
  category: string; // 美食, 甜點 / 咖啡, 逛街 ...
  title: string;
}

export type Currency = 'KRW' | 'TWD' | 'JPY' | 'USD';
export const CURRENCIES: Currency[] = ['KRW', 'TWD', 'JPY', 'USD'];

export interface Expense {
  id: string;
  dayId?: string;
  title: string;
  amount: number;
  currency: Currency;
  category: string;
  payer: string;
  splitAmong: string[]; // member names; empty = everyone
  createdAt: number;
}

export interface Trip {
  id: string;
  name: string;
  destination: string; // used for map searches, e.g. 首爾
  lodging?: string;
  days: Day[];
  wishes: Wish[];
  members?: string[];
  expenses?: Expense[];
  localCurrency?: Currency; // currency spent on the trip
  rateToTwd?: number; // 1 localCurrency = rateToTwd TWD
  updatedAt: number;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
