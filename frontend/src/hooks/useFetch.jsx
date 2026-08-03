import { useEffect, useState, useRef } from 'react';

function useFetchData(fetchFunction) {
  const [data, setData] = useState(null);
  const [isLoading, setLoading] = useState(true);
  const [isSuccess, setSuccess] = useState(false);
  const [error, setError] = useState(null);
  const fetchRef = useRef(fetchFunction);

  fetchRef.current = fetchFunction;

  useEffect(() => {
    let cancelled = false;

    async function fetchData() {
      setLoading(true);
      setSuccess(false);
      setError(null);

      try {
        const response = await fetchRef.current();
        if (cancelled) return;
        setData(response?.result ?? null);
        setSuccess(Boolean(response?.success));
      } catch (err) {
        if (!cancelled) setError(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchData();

    return () => {
      cancelled = true;
    };
  }, []);

  return { data, isLoading, isSuccess, error };
}

export default function useFetch(fetchFunction) {
  const { data, isLoading, isSuccess, error } = useFetchData(fetchFunction);

  return { result: data, isLoading, isSuccess, error };
}
