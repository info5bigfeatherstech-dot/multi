export const DESK_BASE_PATH = '/meh1a-d3sk-1e1e';

export const deskPath = (suffix = ''): string => {
  const clean = String(suffix || '').replace(/^\/+/, '');
  return clean ? `${DESK_BASE_PATH}/${clean}` : DESK_BASE_PATH;
};
