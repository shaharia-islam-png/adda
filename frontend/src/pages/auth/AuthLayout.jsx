import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { LogoMark } from "../../components/common/Logo.jsx";
/** Shared auth shell: outer brand identity (olive/lime/mint). */
export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="flex min-h-full">
      {/* Brand panel */}
      <div className="relative hidden w-[42%] flex-col justify-between bg-olive-700 p-10 text-mint-200 lg:flex">
        <Link to="/" className="flex items-center gap-3">
          <LogoMark size={44} />
          <span className="text-xl font-black tracking-tight text-mint-100">ADDA</span>
        </Link>
        <div>
          <h2 className="text-3xl font-black leading-snug">
            Connect <span className="text-lime-400">Beyond</span> Words.
          </h2>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-mint-300/80">
            Real-time messaging, groups, stories and privacy controls —
            one fresh, trustworthy place for every conversation.
          </p>
          <div className="mt-8 flex gap-3">
            {["#57560f", "#bfbd40", "#e6fccf", "#adaeeb"].map((color) => (
              <span key={color} className="h-8 w-8 rounded-full border-2 border-mint-200/20" style={{ backgroundColor: color }} />
            ))}
          </div>
        </div>
        <p className="text-xs text-mint-300/60">© {new Date().getFullYear()} ADDA — Connect Beyond Words.</p>
      </div>

      {/* Form panel */}
      <div className="flex w-full items-center justify-center bg-mint-100 px-4 py-10 md:px-8">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-md"
        >
          <Link to="/" className="mb-8 flex items-center gap-3 lg:hidden">
            <LogoMark size={40} />
            <span className="text-lg font-black text-olive-700">ADDA</span>
          </Link>
          <h1 className="text-2xl font-black text-olive-700 md:text-3xl">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
        </motion.div>
      </div>
    </div>
  );
}
