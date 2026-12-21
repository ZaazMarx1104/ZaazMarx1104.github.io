# User journeys

Who visits, what they need, and what the site does for each. Every UI decision
in `build.py` and `static/styles.css` should trace back to one of these.

## Visitors

| Visitor | Arrives from | Time they'll give | Leaves happy when they've… |
|---|---|---|---|
| **Recruiter** | LinkedIn, resume, a referral | 30 seconds, often on a phone | understood your role, grabbed the resume, found the email |
| **Hiring manager / founder** | Recruiter's shortlist, a DM | 3–5 minutes | seen one project in depth and judged how you think |
| **Engineer** (interviewer, peer) | A link in a PR, an interview loop | 5–10 minutes | read the architecture and tried the thing |
| **Returning visitor** | Bookmark, a "shipping soon" follow-up | 1 minute | seen what changed |

## Journeys

### 1. Recruiter: "Is this person a fit, and how do I reach them?"

1. Lands on home. **Above the fold on a phone**: name, role, one-line pitch,
   availability, **Email** (primary) and **Resume** (secondary).
2. Optionally opens **Things I’ve made** to sanity-check there is real work.
3. Taps Email or Resume. Done.

Design consequences: email is the primary button, not GitHub. Availability is a
visible chip, not buried in About. No splash, no animation before content.

### 2. Hiring manager: "How do they think about product?"

1. Opens **Things I’ve made** and scans the polaroids. Each card answers *what is it, is it real
   (status), what's it built with* without clicking.
2. Opens the most relevant case study.
3. Reads the **At a glance** box first (role, timeline, status, stack, links),
   then the problem and the demo. Skims the rest using the **Chapters** list.
4. At the bottom: **Next story**, or the **Say hello** call to action.

Design consequences: summary-first case studies; every section has an anchor
so it can be linked; a contact CTA at the end of every case study, where
interest is highest.

### 3. Engineer: "Is the engineering real?"

1. Usually lands straight on a case study from a shared link.
2. Jumps to **Architecture** and **Stack** via the table of contents.
3. Copies the install command or opens the repo.

Design consequences: deep links work (`/projects/<slug>/#architecture`); the
install command has a one-click copy; repo and live links sit in At a glance.

### 4. Returning visitor: "Did it ship yet?"

1. Things I’ve made → status badges show *Shipping soon* vs *Live* at a glance.

Design consequences: status is data in `projects.json`, rendered as a badge;
flipping it is a one-line commit.

## Principles

- **Fast beats fancy.** No frameworks; web fonts load without blocking
  rendering, behind size-matched fallbacks so nothing jumps; video loads only
  when asked. Lighthouse ≥ 95 on every page.
- **Works without JavaScript.** JS only enhances (copy button, inline YouTube).
- **Keyboard and screen reader first-class.** Skip link, visible focus, one
  `h1` per page, landmarks, labelled lists, real links for navigation.
- **Respect motion settings.** Motion is slow (6–20s loops: the sun's glow,
  drifting leaves) and stops entirely under `prefers-reduced-motion`; GIFs
  swap to a still poster.
- **Mobile is the default layout**; wider screens add a sticky table of contents.

## Page map

```
/                       Introduction, availability, email and resume
/work/                  Things I’ve made, grouped by section
/field-notes/           Writing, patents and research
/songbook/              Songs and listening links
/about/                 Background and How I build
/inspirations/          Pinboard
/contact/               Say hello, resume and social links
/projects/<slug>/       Sky header: breadcrumb, title, status → summary
                        → At a glance → Chapters (contents) → Problem → Demo
                        → Architecture → Stack → Try it → What I learned
                        → Previous / Next story → Say hello
```

Cards with an `external_url` (a patent, a paper) link straight out instead of
to a case study.
