import { motion } from "framer-motion";
import {
  ArrowRight,
  Bookmark,
  Check,
  Lock,
  Bell,
  MessageCircle,
  MessagesSquare,
  Mic,
  Play,
  Send,
  ShieldCheck,
  Smartphone,
  Users,
  MonitorSmartphone,
} from "lucide-react";
import { Link } from "react-router-dom";
import { LogoMark } from "../../components/common/Logo.jsx";

const fadeUp = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.5 },
};

function Section({ id, children, className = "" }) {
  return (
    <section id={id} className={`scroll-mt-20 ${className}`}>
      {children}
    </section>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-full bg-mint-100 text-olive-800">
      {/* 1. Navigation */}
      <header className="sticky top-0 z-40 border-b border-mint-300/70 bg-mint-100/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 md:px-6">
          <a href="#top" className="flex items-center gap-2.5">
            <LogoMark size={40} />
            <span className="text-xl font-black tracking-tight text-olive-700">
              ADDA<span className="text-lime-500">.</span>
            </span>
          </a>
          <nav className="hidden items-center gap-6 text-sm font-semibold text-olive-700 md:flex">
            <a href="#features" className="hover:text-lime-500">Features</a>
            <a href="#messaging" className="hover:text-lime-500">Messaging</a>
            <a href="#stories" className="hover:text-lime-500">Stories</a>
            <a href="#groups" className="hover:text-lime-500">Groups</a>
            <a href="#privacy" className="hover:text-lime-500">Privacy</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login" className="btn-ghost">Log in</Link>
            <Link to="/signup" className="btn-primary">
              Get Started <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </header>

      {/* 2. Hero */}
      <Section id="top" className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full opacity-40 blur-3xl"
          style={{ background: "radial-gradient(circle, #bfbd40 0%, transparent 70%)" }}
          aria-hidden
        />
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:px-6 md:py-24">
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-lime-600">
              <span className="h-2 w-2 rounded-full bg-lime-500" /> Real-time communication platform
            </p>
            <h1 className="text-4xl font-black leading-tight tracking-tight text-olive-700 md:text-6xl">
              Connect <span className="text-lime-500">Beyond</span> Words.
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-muted md:text-lg">
              ADDA brings your conversations to life — instant messaging that feels effortless,
              stories that keep everyone close, groups that stay lively, and privacy controls that
              put you in charge. One account, every device.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/signup" className="btn-primary px-6 py-3 text-base">
                Create your account <ArrowRight size={18} />
              </Link>
              <a href="#messaging" className="btn-secondary px-6 py-3 text-base">
                <Play size={16} /> See it in action
              </a>
            </div>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-muted">
              {["Free to start", "Works on phone & desktop", "Your data, your rules"].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <Check size={14} className="text-olive-600" /> {item}
                </span>
              ))}
            </div>
          </motion.div>

          {/* Phone mockup with brand chat preview */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="mx-auto w-full max-w-sm"
          >
            <div className="rounded-[2.2rem] border-[6px] border-olive-700 bg-olive-700 p-1 shadow-panel">
              <div className="rounded-[1.8rem] overflow-hidden bg-mint-200">
                <div className="flex items-center gap-3 border-b border-line bg-surface px-4 py-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-lime-500 text-sm font-bold text-white">RK</span>
                  <div>
                    <p className="text-sm font-bold text-olive-800">Riya Kapoor</p>
                    <p className="flex items-center gap-1 text-[11px] font-medium text-olive-600">
                      <span className="h-1.5 w-1.5 rounded-full bg-olive-600" /> Online
                    </p>
                  </div>
                  <div className="ml-auto flex gap-2 text-muted">
                    <Bell size={17} />
                  </div>
                </div>
                <div className="flex flex-col gap-2.5 p-4 pb-6 text-sm">
                  <div className="bubble-in max-w-[80%] px-3.5 py-2">
                    Morning! The new design tokens landed 🎨
                  </div>
                  <div className="bubble-out ml-auto max-w-[80%] px-3.5 py-2">
                    They look beautiful. Shipping today?
                  </div>
                  <div className="bubble-in max-w-[80%] px-3.5 py-2">
                    <span className="inline-flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20"><Mic size={13} /></span>
                      Voice message · 0:14
                    </span>
                  </div>
                  <div className="bubble-out ml-auto flex max-w-[80%] items-center gap-2 px-3.5 py-2">
                    Yes! 🚀
                    <span className="text-[10px] font-semibold text-olive-700">Seen 12:02</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 rounded-full bg-surface px-3 py-2 shadow-soft">
                    <MessageCircle size={15} className="text-muted" />
                    <span className="text-xs text-muted/70">Message…</span>
                    <Send size={15} className="ml-auto text-lime-500" />
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </Section>

      {/* 3. Product introduction */}
      <Section className="bg-surface py-14 md:py-20">
        <div className="mx-auto max-w-4xl px-4 text-center md:px-6">
          <motion.h2 {...fadeUp} className="text-3xl font-black text-olive-700 md:text-4xl">
            One platform for every conversation
          </motion.h2>
          <motion.p {...fadeUp} className="mt-5 text-base leading-relaxed text-muted md:text-lg">
            ADDA was built for the way people actually talk today — quick replies in the kitchen,
            voice notes on the go, big announcements in group chats, and everyday moments shared
            as stories. Everything happens in real time, everything is saved safely, and everything
            stays unmistakably yours.
          </motion.p>
        </div>
      </Section>

      {/* 4. Main communication features */}
      <Section id="features" className="py-14 md:py-20">
        <div className="mx-auto max-w-6xl px-4 md:px-6">
          <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-black text-olive-700 md:text-4xl">Everything you need to stay close</h2>
            <p className="mt-4 text-muted">Thoughtful features, not feature clutter.</p>
          </motion.div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { icon: MessagesSquare, title: "Real-time messaging", text: "Instant delivery with typing indicators, read receipts and reactions — messages arrive the moment you press send." },
              { icon: Bell, title: "Notifications that matter", text: "Story reactions, contact requests and group invites arrive in real time — your inbox stays calm and distraction-free." },
              { icon: Users, title: "Groups with roles", text: "Create groups, assign admins, manage members and keep the conversation organized." },
              { icon: Bookmark, title: "Stories & status", text: "Share photo, video or text updates that fade away after 24 hours. See who viewed, reply privately." },
              { icon: ShieldCheck, title: "Privacy controls", text: "Choose who sees your online status, last seen and profile picture. Block anyone in one tap." },
              { icon: MonitorSmartphone, title: "Multi-device ready", text: "Start on the web today; the same accounts and conversations will power Android and Windows apps." },
            ].map(({ icon: Icon, title, text }) => (
              <motion.div key={title} {...fadeUp} className="card p-6 transition hover:-translate-y-1 hover:shadow-panel">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-lime-100 text-lime-600">
                  <Icon size={24} />
                </div>
                <h3 className="text-lg font-bold text-olive-700">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </Section>

      {/* 5. Messaging preview */}
      <Section id="messaging" className="bg-surface py-14 md:py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 md:grid-cols-2 md:px-6">
          <motion.div {...fadeUp}>
            <p className="mb-2 text-xs font-bold uppercase tracking-widest text-lime-600">Messaging</p>
            <h2 className="text-3xl font-black text-olive-700 md:text-4xl">Talk like you're together</h2>
            <p className="mt-4 leading-relaxed text-muted">
              Texts, photos, videos, documents, voice notes, stickers and GIFs — all in one composer.
              Reply to a specific message, forward it anywhere, edit a typo, react with a single emoji
              or pin the important stuff to the top. If you lose connection, ADDA queues your message
              and delivers it the moment you're back.
            </p>
            <ul className="mt-6 grid gap-2.5 text-sm font-medium text-olive-800 sm:grid-cols-2">
              {["Typing indicators", "Delivered & seen receipts", "Reactions & replies", "Message editing", "Voice notes", "File sharing"].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-olive-600 text-white"><Check size={12} /></span>
                  {item}
                </li>
              ))}
            </ul>
          </motion.div>
          <motion.div {...fadeUp} className="card overflow-hidden p-0">
            <div className="border-b border-line bg-mint-100 px-4 py-2.5 text-xs font-bold uppercase tracking-widest text-muted">
              Group · Weekend Trip 🏔️
            </div>
            <div className="space-y-3 p-5 text-sm">
              <div className="bubble-in max-w-[85%] px-3.5 py-2">
                Who's bringing the speaker? 🔊
                <span className="mt-1.5 block text-[10px] text-white/70">Dev · 10:31</span>
              </div>
              <div className="ml-auto max-w-[85%]">
                <div className="bubble-out px-3.5 py-2">Me! And marshmallows 🍡</div>
                <p className="mt-1 text-right text-[10px] font-semibold text-olive-700">Seen</p>
              </div>
              <div className="bubble-in max-w-[85%] px-3.5 py-2">
                <span className="mr-1">❤️ 3</span> Could you also grab the tent poles?
                <span className="mt-1.5 block text-[10px] text-white/70">Aisha · 10:33</span>
              </div>
              <div className="flex items-center justify-center gap-1 text-xs text-muted">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted/60" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted/60 [animation-delay:120ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted/60 [animation-delay:240ms]" />
                Aisha is typing…
              </div>
            </div>
          </motion.div>
        </div>
      </Section>

      {/* 6. Stories preview */}
      <Section id="stories" className="py-14 md:py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 md:grid-cols-2 md:px-6">
          <motion.div {...fadeUp}>
            <p className="mb-2 text-xs font-bold uppercase tracking-widest text-lime-600">Stories</p>
            <h2 className="text-3xl font-black text-olive-700 md:text-4xl">Moments that disappear in 24 hours</h2>
            <p className="mt-4 leading-relaxed text-muted">
              Share a photo, a video or a quick text update with the people who matter. Reactions
              arrive instantly and stay attached even after a refresh, friends reply privately to
              your inbox, and you can see exactly who viewed each story.
            </p>
            <div className="mt-6 flex flex-wrap gap-2 text-xs font-bold">
              {["Text", "Photo", "Video", "24h expiry", "Private replies"].map((chip) => (
                <span key={chip} className="rounded-full bg-mint-200 px-4 py-1.5 text-olive-700">{chip}</span>
              ))}
            </div>
          </motion.div>
          <motion.div {...fadeUp} className="order-first md:order-last">
            <div className="card p-6">
              <div className="mb-4 flex items-center justify-between">
                <p className="text-sm font-bold text-olive-700">Latest stories</p>
                <span className="rounded-full bg-lime-500 px-3 py-1 text-xs font-bold text-olive-900">+ Add</span>
              </div>
              <div className="flex justify-between gap-3">
                {[
                  { name: "You", ring: "bg-olive-300", emoji: "🙂" },
                  { name: "Rafsan", ring: "bg-lime-500", emoji: "🎧" },
                  { name: "Nusrat", ring: "bg-lime-500", emoji: "☕" },
                  { name: "Gaming", ring: "bg-peri-300", emoji: "🎮" },
                  { name: "Friends", ring: "bg-olive-300", emoji: "🎉" },
                ].map(({ name, ring, emoji }) => (
                  <div key={name} className="flex flex-col items-center gap-1.5">
                    <span className={`flex h-14 w-14 items-center justify-center rounded-full p-[3px] ${ring}`}>
                      <span className="flex h-full w-full items-center justify-center rounded-full bg-mint-100 text-lg">
                        {emoji}
                      </span>
                    </span>
                    <span className="text-[10px] font-bold text-muted">{name}</span>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-center text-xs text-muted">
                Tap a story to view · react with an emoji · reply goes straight to the inbox
              </p>
            </div>
          </motion.div>
        </div>
      </Section>

      {/* 7. Group communication preview */}
      <Section id="groups" className="bg-surface py-14 md:py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 md:grid-cols-2 md:px-6">
          <motion.div {...fadeUp}>
            <p className="mb-2 text-xs font-bold uppercase tracking-widest text-lime-600">Groups</p>
            <h2 className="text-3xl font-black text-olive-700 md:text-4xl">Made for plans, teams & communities</h2>
            <p className="mt-4 leading-relaxed text-muted">
              Spin up a group in seconds. Owners and admins manage members and permissions;
              everyone else just chats. Share media, react to announcements, mention a friend
              with @name to make sure they don't miss it — and leave gracefully without losing history.
            </p>
            <div className="mt-6 flex flex-wrap gap-2 text-xs font-bold">
              {["Owner", "Admin", "Member"].map((role, index) => (
                <span
                  key={role}
                  className={`rounded-full px-4 py-1.5 ${
                    index === 0 ? "bg-olive-600 text-mint-200" : index === 1 ? "bg-lime-500 text-white" : "bg-mint-200 text-olive-700"
                  }`}
                >
                  {role}
                </span>
              ))}
            </div>
          </motion.div>
          <motion.div {...fadeUp} className="card p-6">
            {[
              { name: "Weekend Trip 🏔️", members: 12, role: "You are admin", color: "#57560f" },
              { name: "Product Standup", members: 8, role: "You are member", color: "#bfbd40" },
              { name: "Family ❤️", members: 6, role: "You are owner", color: "#3a390a" },
            ].map((group) => (
              <div key={group.name} className="mb-3 flex items-center gap-3 rounded-2xl border border-line bg-mint-50 p-3.5 last:mb-0">
                <span
                  className="flex h-11 w-11 items-center justify-center rounded-2xl text-sm font-black text-white"
                  style={{ backgroundColor: group.color }}
                >
                  {group.name.slice(0, 2).trim()}
                </span>
                <div className="flex-1">
                  <p className="text-sm font-bold text-olive-800">{group.name}</p>
                  <p className="text-xs text-muted">{group.members} members</p>
                </div>
                <span className="rounded-full bg-sand px-3 py-1 text-[10px] font-bold text-muted">{group.role}</span>
              </div>
            ))}
          </motion.div>
        </div>
      </Section>

      {/* 8. Privacy and security */}
      <Section id="privacy" className="bg-olive-700 py-14 text-mint-100 md:py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 md:grid-cols-2 md:px-6">
          <motion.div {...fadeUp}>
            <p className="mb-2 text-xs font-bold uppercase tracking-widest text-lime-300">Privacy & security</p>
            <h2 className="text-3xl font-black md:text-4xl">Your conversations, under your control</h2>
            <p className="mt-4 leading-relaxed text-mint-300/90">
              Decide who can see when you were last online. Keep your profile picture for contacts only.
              Block anyone instantly — blocked users can't message you, or find you in search.
              Set disappearing timers on conversations so sensitive chats clean up after themselves.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                "Granular visibility settings",
                "Disappearing messages",
                "Block & report in one tap",
                "Secure sessions & sign-out everywhere",
              ].map((item) => (
                <span key={item} className="flex items-center gap-2 text-sm font-medium">
                  <Lock size={15} className="text-lime-300" /> {item}
                </span>
              ))}
            </div>
          </motion.div>
          <motion.div {...fadeUp} className="rounded-3xl bg-olive-800/60 p-6 ring-1 ring-mint-300/10">
            {[
              { label: "Last seen", value: "My contacts" },
              { label: "Online status", value: "My contacts" },
              { label: "Profile picture", value: "Everyone" },
              { label: "Blocked users", value: "2 people" },
            ].map((row) => (
              <div key={row.label} className="mb-3 flex items-center justify-between rounded-2xl bg-olive-900/40 px-4 py-3 last:mb-0">
                <span className="text-sm font-semibold text-mint-200">{row.label}</span>
                <span className="rounded-full bg-mint-200/10 px-3 py-1 text-xs font-bold text-mint-300">{row.value}</span>
              </div>
            ))}
            <p className="mt-4 text-xs leading-relaxed text-mint-300/70">
              Honest by design: transport is encrypted over HTTPS/WSS. End-to-end encryption is kept out
              of version 1 until a properly reviewed protocol is adopted — we won't pretend otherwise.
            </p>
          </motion.div>
        </div>
      </Section>

      {/* 9. Responsive feature presentation + CTA */}
      <Section className="py-14 md:py-20">
        <div className="mx-auto max-w-6xl px-4 md:px-6">
          <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-black text-olive-700 md:text-4xl">Every screen, every size</h2>
            <p className="mt-4 text-muted">
              ADDA adapts beautifully — a focused one-hand layout on phones, a multi-panel
              command center on desktop. Same account, same conversations, everywhere.
            </p>
          </motion.div>
          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {[
              { icon: Smartphone, title: "Mobile", text: "Full-screen chat, bottom navigation, thumb-friendly composer." },
              { icon: MonitorSmartphone, title: "Desktop", text: "Sidebar + list + chat panels, keyboard-first navigation." },
              { icon: Users, title: "Tablet", text: "Split views that use every inch without feeling crowded." },
            ].map(({ icon: Icon, title, text }) => (
              <motion.div key={title} {...fadeUp} className="card p-6 text-center">
                <Icon size={26} className="mx-auto mb-3 text-lime-500" />
                <h3 className="font-bold text-olive-700">{title}</h3>
                <p className="mt-1.5 text-sm text-muted">{text}</p>
              </motion.div>
            ))}
          </div>

          <motion.div
            {...fadeUp}
            className="mx-auto mt-16 max-w-3xl rounded-3xl bg-lime-500 p-8 text-center text-white shadow-panel md:p-12"
          >
            <h3 className="text-2xl font-black md:text-3xl">Ready to connect beyond words?</h3>
            <p className="mt-3 text-white/90">
              Create your free account and start talking in under a minute.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link to="/signup" className="rounded-xl bg-white px-7 py-3 text-sm font-bold text-lime-600 transition hover:bg-mint-100">
                Get Started — it's free
              </Link>
              <Link to="/login" className="rounded-xl border-2 border-white/60 px-7 py-3 text-sm font-bold text-white transition hover:bg-white/10">
                Log in
              </Link>
            </div>
          </motion.div>
        </div>
      </Section>

      {/* 10. Footer */}
      <footer className="border-t border-olive-800 bg-olive-700 py-10 text-mint-300">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 md:grid-cols-3 md:px-6">
          <div>
            <div className="flex items-center gap-2.5">
              <LogoMark size={36} />
              <span className="text-lg font-black text-mint-100">ADDA.</span>
            </div>
            <p className="mt-3 max-w-xs text-sm text-mint-300/80">
              Connect Beyond Words. A modern, friendly and trustworthy way to talk and share.
            </p>
          </div>
          <div>
            <h4 className="mb-3 text-xs font-bold uppercase tracking-widest text-mint-100">Product</h4>
            <ul className="space-y-2 text-sm">
              <li><a href="#features" className="hover:text-lime-300">Features</a></li>
              <li><a href="#messaging" className="hover:text-lime-300">Messaging</a></li>
              <li><a href="#stories" className="hover:text-lime-300">Stories</a></li>
              <li><a href="#privacy" className="hover:text-lime-300">Privacy</a></li>
            </ul>
          </div>
          <div>
            <h4 className="mb-3 text-xs font-bold uppercase tracking-widest text-mint-100">Account</h4>
            <ul className="space-y-2 text-sm">
              <li><Link to="/login" className="hover:text-lime-300">Log in</Link></li>
              <li><Link to="/signup" className="hover:text-lime-300">Create account</Link></li>
              <li><Link to="/forgot-password" className="hover:text-lime-300">Reset password</Link></li>
            </ul>
          </div>
        </div>
        <div className="mx-auto mt-8 max-w-6xl px-4 text-xs text-mint-300/60 md:px-6">
          © {new Date().getFullYear()} ADDA. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
