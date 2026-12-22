let deskPortal = false;

export const markDeskPortal = (): void => {
  deskPortal = true;
};

export const isDeskPortal = (): boolean => deskPortal;
