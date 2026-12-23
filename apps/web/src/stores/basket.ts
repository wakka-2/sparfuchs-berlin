import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface BasketItem {
  productId: string;
  name: string;
  quantity: number;
}

interface BasketState {
  items: BasketItem[];
  addItem: (productId: string, name: string) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  /** Add a shared list: new products are added, known ones keep the larger quantity */
  mergeItems: (items: BasketItem[]) => void;
  clear: () => void;
  getItemCount: () => number;
}

export const useBasketStore = create<BasketState>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (productId, name) => {
        set((state) => {
          const existing = state.items.find((i) => i.productId === productId);
          if (existing) {
            return {
              items: state.items.map((i) =>
                i.productId === productId ? { ...i, quantity: i.quantity + 1 } : i,
              ),
            };
          }
          return { items: [...state.items, { productId, name, quantity: 1 }] };
        });
      },

      removeItem: (productId) => {
        set((state) => ({
          items: state.items.filter((i) => i.productId !== productId),
        }));
      },

      updateQuantity: (productId, quantity) => {
        if (quantity < 1 || quantity > 99) return;
        set((state) => ({
          items: state.items.map((i) =>
            i.productId === productId ? { ...i, quantity } : i,
          ),
        }));
      },

      mergeItems: (incoming) => {
        set((state) => {
          const merged = new Map(state.items.map((i) => [i.productId, i]));
          for (const i of incoming) {
            const own = merged.get(i.productId);
            merged.set(i.productId, own ? { ...own, quantity: Math.max(own.quantity, i.quantity) } : i);
          }
          return { items: [...merged.values()] };
        });
      },

      clear: () => set({ items: [] }),

      getItemCount: () => {
        const items = get().items;
        return Array.isArray(items) ? items.reduce((sum, i) => sum + i.quantity, 0) : 0;
      },
    }),
    {
      name: "sparfuchs-basket",
      merge: (persisted, current) => {
        const p = persisted as Partial<BasketState> | null;
        return {
          ...current,
          items: Array.isArray(p?.items) ? p.items : [],
        };
      },
    },
  ),
);
