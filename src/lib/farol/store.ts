import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type Contact = { name: string; phone: string };

type FarolState = {
  contacts: Contact[];
  ownerName: string;
  policeNumber: string;
  training: boolean;
  onboarded: boolean;
  setContact: (index: number, patch: Partial<Contact>) => void;
  setOwnerName: (value: string) => void;
  setPoliceNumber: (value: string) => void;
  setTraining: (value: boolean) => void;
  setOnboarded: (value: boolean) => void;
  replaceAll: (data: {
    contacts: Contact[];
    ownerName: string;
    policeNumber: string;
  }) => void;
};

export function five(contacts: Contact[] | undefined): Contact[] {
  const source = Array.isArray(contacts) ? contacts.slice(0, 5) : [];
  const next = source.map((contact) => ({
    name: typeof contact?.name === "string" ? contact.name : "",
    phone: typeof contact?.phone === "string" ? contact.phone : "",
  }));
  while (next.length < 5) next.push({ name: "", phone: "" });
  return next;
}

const memoryStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

export const useFarol = create<FarolState>()(
  persist(
    (set) => ({
      contacts: five([]),
      ownerName: "",
      policeNumber: "190",
      training: false,
      onboarded: false,
      setContact: (index, patch) =>
        set((state) => {
          const contacts = five(state.contacts);
          return {
            contacts: contacts.map((contact, i) => {
              if (i !== index) return contact;
              return {
                name: (patch.name ?? contact.name).slice(0, 40),
                phone: (patch.phone ?? contact.phone).slice(0, 24),
              };
            }),
          };
        }),
      setOwnerName: (ownerName) => set({ ownerName: ownerName.slice(0, 60) }),
      setPoliceNumber: (policeNumber) =>
        set({ policeNumber: policeNumber.replace(/\D/g, "").slice(0, 8) }),
      setTraining: (training) => set({ training }),
      setOnboarded: (onboarded) => set({ onboarded }),
      replaceAll: (data) =>
        set({
          contacts: five(data.contacts).map((contact) => ({
            name: contact.name.slice(0, 40),
            phone: contact.phone.slice(0, 24),
          })),
          ownerName: data.ownerName.slice(0, 60),
          policeNumber: data.policeNumber.replace(/\D/g, "").slice(0, 8),
        }),
    }),
    {
      name: "farol-v1",
      skipHydration: true,
      storage: createJSONStorage(() =>
        typeof window === "undefined" ? memoryStorage : localStorage,
      ),
    },
  ),
);
