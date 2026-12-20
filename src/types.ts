export type Meal = '早餐' | '午餐' | '下午茶' | '晚餐' | '宵夜';
export const MEALS: Meal[] = ['早餐', '午餐', '下午茶', '晚餐', '宵夜'];

export interface Item {
  id: string;
  time?: string; // "HH:MM"
  meal?: Meal;
  title: string;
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

export interface Trip {
  id: string;
  name: string;
  destination: string; // used for map searches, e.g. 首爾
  lodging?: string;
  days: Day[];
  wishes: Wish[];
  updatedAt: number;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
