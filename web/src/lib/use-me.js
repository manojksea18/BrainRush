"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

// Current user, null for guests, undefined while loading.
export function useMe() {
  const [me, setMe] = useState(undefined);
  useEffect(() => { api("/auth/me").then((d) => setMe(d.user)).catch(() => setMe(null)); }, []);
  return me;
}
