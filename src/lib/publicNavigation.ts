export interface PublicNavigationAllocationInput {
  visibleScholarPrimaryItems: string[];
  visibleScholarOverflowItems: string[];
  showNetwork: boolean;
  reducedDesktop: boolean;
}

export interface PublicNavigationAllocation {
  directItems: string[];
  overflowItems: string[];
  mobileItems: string[];
}

const uniqueScholarItems = (items: string[]) => Array.from(new Set(items.filter(item => item && item !== "Network")));

export function allocatePublicNavigation(input: PublicNavigationAllocationInput): PublicNavigationAllocation {
  const directScholarItems = uniqueScholarItems(input.visibleScholarPrimaryItems);
  const overflowScholarItems = uniqueScholarItems(input.visibleScholarOverflowItems).filter(item => !directScholarItems.includes(item));
  const directItems = [...directScholarItems];
  const overflowItems = [...overflowScholarItems];

  if (input.showNetwork) {
    if (input.reducedDesktop) overflowItems.unshift("Network");
    else {
      const projectsIndex = directItems.indexOf("Projects");
      directItems.splice(projectsIndex >= 0 ? projectsIndex + 1 : directItems.length, 0, "Network");
    }
  }

  const mobileItems = input.showNetwork
    ? [...directScholarItems, "Network", ...overflowScholarItems]
    : [...directScholarItems, ...overflowScholarItems];

  return { directItems, overflowItems, mobileItems };
}
