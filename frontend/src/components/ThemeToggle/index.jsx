import { motion, AnimatePresence } from 'framer-motion';
import { useDispatch, useSelector } from 'react-redux';
import { setTheme } from '@/redux/theme/actions';
import { selectTheme } from '@/redux/theme/selectors';

// ─── Spring config ─────────────────────────────────────────────────────────
const SPRING = { type: 'spring', stiffness: 280, damping: 26 };

// ─── Individual star used in dark mode ─────────────────────────────────────
function Star({ style }) {
  return (
    <motion.span
      initial={{ opacity: 0, scale: 0 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0 }}
      transition={{ duration: 0.3 }}
      style={{
        position: 'absolute',
        width: 3,
        height: 3,
        borderRadius: '50%',
        background: '#fff',
        boxShadow: '0 0 4px #fff',
        ...style,
      }}
    />
  );
}

// ─── Cloud puff used in light mode ─────────────────────────────────────────
function Cloud({ style }) {
  return (
    <motion.span
      initial={{ x: -10, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: -10, opacity: 0 }}
      transition={{ duration: 0.35 }}
      style={{
        position: 'absolute',
        background: 'rgba(255,255,255,0.9)',
        borderRadius: 999,
        filter: 'blur(1px)',
        ...style,
      }}
    />
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────
export default function ThemeToggle() {
  const dispatch = useDispatch();
  const currentTheme = useSelector(selectTheme);
  const isDark = currentTheme === 'dark';

  const toggle = () => {
    const next = isDark ? 'light' : 'dark';
    dispatch(setTheme(next));
    document.documentElement.classList.toggle('dark', next === 'dark');
  };

  return (
    <motion.button
      onClick={toggle}
      aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      aria-pressed={isDark}
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.96 }}
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        width: 88,
        height: 40,
        borderRadius: 999,
        padding: 5,
        cursor: 'pointer',
        overflow: 'hidden',
        border: 'none',
        outline: 'none',
        background: isDark
          ? 'linear-gradient(135deg, #0F111A 0%, #1a1d2e 100%)'
          : 'linear-gradient(135deg, #56b4e9 0%, #87CEEB 60%, #b3e0f7 100%)',
        boxShadow: isDark
          ? '0 0 0 1.5px rgba(255,255,255,0.07), 0 8px 24px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.04)'
          : '0 0 0 1.5px rgba(100,180,240,0.35), 0 8px 24px rgba(86,180,233,0.25)',
        transition: 'background 0.5s ease, box-shadow 0.4s ease',
      }}
    >
      {/* ── Background scene (stars | clouds) ─────────────────────── */}
      <AnimatePresence mode="wait">
        {isDark ? (
          <motion.span key="stars" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <Star style={{ top: '18%', left: '10%' }} />
            <Star style={{ top: '55%', left: '22%', width: 2, height: 2 }} />
            <Star style={{ top: '30%', left: '38%', width: 2, height: 2, boxShadow: '0 0 3px #fff' }} />
            <Star style={{ top: '70%', left: '50%', width: 2, height: 2 }} />
            <Star style={{ top: '20%', left: '58%', width: 3, height: 3 }} />
          </motion.span>
        ) : (
          <motion.span key="clouds" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            {/* Ground strip */}
            <motion.span
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              style={{
                position: 'absolute', bottom: 0, left: 0, right: 0,
                height: 12,
                background: 'linear-gradient(to top, #a8e063, #80c850)',
                borderRadius: '0 0 999px 999px',
              }}
            />
            <Cloud style={{ top: '12%', left: '14%', width: 22, height: 8 }} />
            <Cloud style={{ top: '38%', left: '30%', width: 14, height: 5 }} />
          </motion.span>
        )}
      </AnimatePresence>

      {/* ── Sliding knob (sun | moon) ──────────────────────────────── */}
      <motion.span
        layout
        transition={SPRING}
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 30,
          height: 30,
          borderRadius: '50%',
          marginLeft: isDark ? 'auto' : 0,
          background: isDark
            ? 'linear-gradient(135deg, #E8EAF6, #C5CAE9)'
            : 'linear-gradient(135deg, #FFE066, #FFB700)',
          boxShadow: isDark
            ? '0 0 0 2px rgba(255,255,255,0.15), 0 4px 12px rgba(0,0,0,0.45)'
            : '0 0 0 2px rgba(255,200,0,0.25), 0 4px 12px rgba(255,183,0,0.45)',
          transition: 'background 0.45s ease, box-shadow 0.4s ease',
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {isDark ? (
            <motion.svg
              key="moon"
              viewBox="0 0 24 24"
              width={15} height={15}
              initial={{ rotate: -45, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: 45, opacity: 0 }}
              transition={{ duration: 0.28 }}
            >
              {/* Crescent silhouette */}
              <path
                d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
                fill="#7986CB"
              />
              {/* Crater details */}
              <circle cx="10" cy="8"  r="1.2" fill="rgba(255,255,255,0.28)" />
              <circle cx="14" cy="14" r="0.9" fill="rgba(255,255,255,0.22)" />
              <circle cx="8"  cy="14" r="1.5" fill="rgba(255,255,255,0.18)" />
            </motion.svg>
          ) : (
            <motion.svg
              key="sun"
              viewBox="0 0 24 24"
              width={15} height={15}
              initial={{ rotate: 90, opacity: 0, scale: 0.5 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              exit={{ rotate: -90, opacity: 0, scale: 0.5 }}
              transition={{ duration: 0.28 }}
            >
              <circle cx="12" cy="12" r="5" fill="#FF8F00" />
              <g stroke="#FF8F00" strokeWidth="2" strokeLinecap="round">
                <line x1="12" y1="2"  x2="12" y2="5" />
                <line x1="12" y1="19" x2="12" y2="22" />
                <line x1="2"  y1="12" x2="5"  y2="12" />
                <line x1="19" y1="12" x2="22" y2="12" />
                <line x1="4.93" y1="4.93" x2="7.05" y2="7.05" />
                <line x1="16.95" y1="16.95" x2="19.07" y2="19.07" />
                <line x1="4.93" y1="19.07" x2="7.05" y2="16.95" />
                <line x1="16.95" y1="7.05"  x2="19.07" y2="4.93" />
              </g>
            </motion.svg>
          )}
        </AnimatePresence>
      </motion.span>
    </motion.button>
  );
}
