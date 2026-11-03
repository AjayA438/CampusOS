import { useEffect, useState } from 'react';

/**
 * Brief loading flag used to show skeleton states while a screen's data
 * settles (storage reads are instant; real APIs will map 1:1 onto this).
 */
export default function useLoading(ms = 280) {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return loading;
}
