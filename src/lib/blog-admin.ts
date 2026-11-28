export const isBlogAdmin = (userId?: string | null, adminId?: string | null) =>
  !!adminId && userId === adminId
