import { RegistryContext } from "@effect/atom-react";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import type { ReactNode } from "react";

export const appAtomRegistry = AtomRegistry.make();

export function FarmAtomRegistryProvider(props: { readonly children: ReactNode }) {
  return (
    <RegistryContext.Provider value={appAtomRegistry}>{props.children}</RegistryContext.Provider>
  );
}
