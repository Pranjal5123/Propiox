import useCountUp from '@/hooks/useCountUp';

export default function AnimatedCount({
  value,
  enabled = true,
  duration = 1000,
  decimals = 0,
  format,
}) {
  const count = useCountUp(Number(value) || 0, { duration, enabled, decimals });
  return format ? format(count) : count;
}
