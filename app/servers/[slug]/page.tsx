import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CheckCircle2,
  Clock3,
  Coins,
  ExternalLink,
  Gamepad2,
  Globe2,
  Heart,
  MessageSquare,
  RadioTower,
  ShieldAlert,
  ShieldCheck,
  Star,
  Users,
  Zap
} from "lucide-react";
import { ServerProfileActions } from "@/components/ServerProfileActions";
import { currentUser } from "@/lib/auth";
import { compact, daysLeft, minutesLabel, points, shortDate } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { activePremiumPlan } from "@/lib/premium";
import { serverJoinAddress } from "@/lib/server-address";
import { safeMediaPath } from "@/lib/server-profile";
import { SAMPLE_SITE } from "@/lib/sample-site";
import { bridgeStateAt } from "@/lib/server-liveness";
import { getServerPresence } from "@/lib/server-presence-query";
import { ServerPresenceStats } from "@/components/ServerPresenceStats";
import { ServerProfileLiveSync } from "@/components/ServerProfileLiveSync";
import { publicPageMetadata } from "@/lib/site-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const server = await prisma.server.findUnique({
    where: { slug },
    select: { slug: true, name: true, description: true, status: true, trustStatus: true }
  });
  if (!server || server.status === "REMOVED" || server.trustStatus === "BLACKLISTED") notFound();
  return publicPageMetadata(
    `/servers/${encodeURIComponent(server.slug)}`,
    `${server.name} | KarixMC`,
    server.description
  );
}

export default async function ServerProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await currentUser();
  const server = await prisma.server.findUnique({
    where: { slug },
    include: {
      owner: { select: { id: true, username: true, bio: true, avatarUrl: true, createdAt: true } },
      items: { where: { status: "ACTIVE" }, orderBy: { pricePoints: "asc" } },
      comments: {
        include: { user: { select: { username: true, avatarUrl: true } } },
        orderBy: { createdAt: "desc" },
        take: 20
      },
      hourlyStats: {
        orderBy: { hourStart: "desc" },
        take: 12
      },
      likes: { where: { userId: user?.id || "__guest__" } },
      favorites: { where: { userId: user?.id || "__guest__" } },
      _count: { select: { likes: true, favorites: true, comments: true, reports: true, sessions: true } }
    }
  });

  if (!server || server.status === "REMOVED" || server.trustStatus === "BLACKLISTED") {
    notFound();
  }

  const [sessionTotals, deliveredPurchases, presence] = await Promise.all([
    prisma.serverSession.aggregate({
      where: { serverId: server.id },
      _sum: { activeSeconds: true, rewardedPoints: true, suspiciousScore: true }
    }),
    prisma.purchase.count({ where: { serverId: server.id, status: "DELIVERED" } }),
    getServerPresence([server])
  ]);

  const bridgeState = bridgeStateAt(server);
  const officialShowcase = server.isOfficialShowcase && !SAMPLE_SITE;
  const joinAddress = serverJoinAddress(server.host, server.port);
  const premiumPlan = activePremiumPlan(server.premiumPlan, server.premiumUntil);
  const gallery = server.galleryImages.split(",").map((image) => safeMediaPath(image)).filter(Boolean).slice(0, 5);
  const rules = server.rules.split("\n").map((rule) => rule.trim()).filter(Boolean);
  const ownerInitials = server.owner.username.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();

  return (
    <main className="server-profile-page">
      {SAMPLE_SITE ? null : <ServerProfileLiveSync />}
      <section className="server-profile-hero" style={{ "--profile-image": `url(${safeMediaPath(server.bannerImage) || "/voxel-network.png"})` } as React.CSSProperties}>
        <div className="container server-profile-hero-inner">
          <div className="profile-breadcrumbs"><Link href="/">Servers</Link><span>/</span><span>{server.name}</span></div>
          <div className="server-profile-title-row">
            <div>
              <div className="inline-actions">
                <span className={`status-pill trust-${server.trustStatus.toLowerCase()}`}><ShieldCheck size={13} /> {server.trustStatus}</span>
                <span className={`status-pill ${SAMPLE_SITE ? "official-showcase-pill" : `bridge-${bridgeState}`}`}><RadioTower size={13} /> {SAMPLE_SITE ? "Sample world" : `Bridge ${bridgeState}`}</span>
                {officialShowcase ? <span className="status-pill official-showcase-pill"><ShieldCheck size={13} /> Official live demo</span> : null}
                {premiumPlan !== "NONE" ? <span className={`status-pill trust-${premiumPlan.toLowerCase()}`}><Zap size={13} /> {premiumPlan} / {daysLeft(server.premiumUntil)}</span> : null}
              </div>
              <h1>{server.name}</h1>
              <p>{server.description}</p>
            </div>
            <div className="server-connect-panel">
              <span>Join address</span>
              <code>{joinAddress}</code>
              <div className="tag-row"><span className="tag">{server.version}</span><span className="tag">{server.region}</span>{server.tags.split(",").map((tag) => <span className="tag" key={tag}>{tag.trim()}</span>)}</div>
            </div>
          </div>
          <ServerPresenceStats presence={presence.get(server.id)!} />
          <div className="profile-metrics-strip">
            <div><Coins size={17} /><span>Campaign pool</span><strong>{compact(server.pointPool)}</strong></div>
            <div><Zap size={17} /><span>Earn rate</span><strong>{server.rewardRatePerSecond}/s</strong></div>
            <div><Users size={17} /><span>Paid cap</span><strong>{server.maxPaidPlayers}</strong></div>
            <div><Gamepad2 size={17} /><span>Verified play</span><strong>{minutesLabel(sessionTotals._sum.activeSeconds ?? 0)}</strong></div>
            <div><CheckCircle2 size={17} /><span>Delivered perks</span><strong>{deliveredPurchases}</strong></div>
          </div>
        </div>
      </section>

      <div className="container profile-content-grid">
        <div className="profile-main-column">
          {officialShowcase ? (
            <aside className="official-showcase-disclosure" aria-label="Official showcase disclosure">
              <ShieldCheck size={22} />
              <div>
                <p className="eyebrow">KarixMC operated test world</p>
                <h2>Use this server to verify the complete product</h2>
                <p>This is a real, joinable Paper server operated by KarixMC. It exists so players and creators can test the bridge, rewards, and store delivery before independent communities join the marketplace. Its activity is real; it is not a third-party endorsement or testimonial.</p>
                <div className="showcase-quickstart">
                  <strong>First-time Minecraft login</strong>
                  <ol>
                    <li>Join <code>{joinAddress}</code>.</li>
                    <li>Run <code>/register YOUR_PASSWORD YOUR_PASSWORD</code> with 10–64 characters. Use a different password from your website account.</li>
                    <li>After registering on any one demo world, use <code>/login YOUR_PASSWORD</code> on the other two. Registration is shared; the worlds, reward pools, and delivery queues are not.</li>
                  </ol>
                </div>
              </div>
            </aside>
          ) : null}
          <section className="panel profile-about-section">
            <div className="panel-header compact-heading"><div><p className="eyebrow"><Globe2 size={14} /> About</p><h2>The server story</h2></div></div>
            <p className="profile-long-copy">{server.longDescription || server.description}</p>
            <div className="inline-actions external-links">
              {server.websiteUrl ? <a className="ghost-button" href={server.websiteUrl} target="_blank" rel="noreferrer"><Globe2 size={15} /> Website</a> : null}
              {server.discordUrl ? <a className="ghost-button" href={server.discordUrl} target="_blank" rel="noreferrer"><MessageSquare size={15} /> Discord</a> : null}
              {server.supportUrl ? <a className="ghost-button" href={server.supportUrl} target="_blank" rel="noreferrer"><ExternalLink size={15} /> External support</a> : null}
            </div>
          </section>

          {gallery.length ? (
            <section className="profile-gallery" aria-label={`${server.name} screenshots`}>
              {gallery.map((image, index) => <div className="gallery-image" key={`${image}-${index}`} style={{ backgroundImage: `url(${image})` }}><span>View {index + 1}</span></div>)}
            </section>
          ) : null}

          <section className="panel">
            <div className="panel-header compact-heading"><div><p className="eyebrow"><Coins size={14} /> Store</p><h2>Spend earned points</h2><p>Campaign credits cannot be used here. Only points earned by playing can buy these items.</p></div></div>
            <ServerProfileActions
              serverId={server.id}
              serverName={server.name}
              joinAddress={joinAddress}
              authenticated={Boolean(user)}
              liked={Boolean(server.likes.length)}
              favorited={Boolean(server.favorites.length)}
              likes={server._count.likes}
              favorites={server._count.favorites}
              items={server.items.map((item) => ({
                id: item.id,
                name: item.name,
                description: item.description,
                pricePoints: item.pricePoints,
                requiresOnline: item.requiresOnline
              }))}
            />
          </section>

          <section className="panel">
            <div className="panel-header compact-heading"><div><p className="eyebrow"><MessageSquare size={14} /> Community</p><h2>Verified player reviews</h2><p>Players must meet this server&apos;s {minutesLabel(server.minPlaySecondsForComment)} verified-play requirement before posting.</p></div><span className="badge">{server._count.comments}</span></div>
            <div className="review-list">
              {server.comments.map((comment) => {
                const initials = comment.user.username.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
                const avatar = safeMediaPath(comment.user.avatarUrl);
                return <article className="review-card" key={comment.id}><div className="mini-avatar" style={avatar ? { backgroundImage: `url(${avatar})` } : undefined}>{!avatar ? initials : null}</div><div><div><strong>{comment.user.username}</strong><span>{shortDate(comment.createdAt)}</span></div><p>{comment.body}</p></div></article>;
              })}
              {!server.comments.length ? <div className="empty-state compact-empty">No verified reviews yet.</div> : null}
            </div>
          </section>
        </div>

        <aside className="profile-side-column">
          <section className="panel owner-profile-card">
            <div className="profile-avatar small" style={safeMediaPath(server.owner.avatarUrl) ? { backgroundImage: `url(${safeMediaPath(server.owner.avatarUrl)})` } : undefined}>{!safeMediaPath(server.owner.avatarUrl) ? ownerInitials : null}</div>
            <p className="eyebrow">{officialShowcase ? "Platform operator" : "Server creator"}</p>
            <h3>{server.owner.username}</h3>
            <p>{officialShowcase ? "KarixMC team account responsible for this official test world." : server.owner.bio || "KarixMC community creator."}</p>
            <span>Member since {shortDate(server.owner.createdAt)}</span>
            <Link className="ghost-button" href={`/members/${server.owner.id}`}><ExternalLink size={15} /> View member profile</Link>
          </section>

          <section className="panel trust-panel">
            <div className="panel-header compact-heading"><div><p className="eyebrow"><ShieldCheck size={14} /> Integrity</p><h3>Reward protection</h3></div></div>
            <div className="trust-check-list">
              <div><ShieldCheck size={17} /><span><strong>Signed bridge</strong><small>{server.lastPluginVersion || "No version reported"}</small></span></div>
              <div><Clock3 size={17} /><span><strong>Plugin connection</strong><small>{server.lastConfigSyncAt ? shortDate(server.lastConfigSyncAt) : "Not connected"}</small></span></div>
              <div><RadioTower size={17} /><span><strong>Last player activity</strong><small>{server.lastHeartbeatAt ? shortDate(server.lastHeartbeatAt) : "Waiting for an online player"}</small></span></div>
              <div><Coins size={17} /><span><strong>Rewards issued</strong><small>{points(sessionTotals._sum.rewardedPoints ?? 0)} earned points</small></span></div>
              <div><ShieldAlert size={17} /><span><strong>Open reports</strong><small>{server._count.reports} submitted</small></span></div>
            </div>
            <p className="supporting-copy">KarixMC calculates rewards server-side. Reports and signed heartbeat history help moderators detect missing or suspicious activity.</p>
          </section>

          <section className="panel">
            <div className="panel-header compact-heading"><div><p className="eyebrow"><Users size={14} /> Activity</p><h3>Linked-player activity</h3><p>Hourly samples of linked player sessions. These are not total Minecraft player counts.</p></div></div>
            <div className="hourly-stat-list">
              {server.hourlyStats.map((stat) => {
                const average = stat.sampleCount ? Math.round(stat.onlinePlayerTotal / stat.sampleCount) : 0;
                return (
                  <div key={stat.id}>
                    <span>{shortDate(stat.hourStart)}</span>
                    <strong>{average} avg</strong>
                    <small>{stat.peakOnline} peak</small>
                  </div>
                );
              })}
              {!server.hourlyStats.length ? <div className="empty-state compact-empty">Hourly samples appear after plugin heartbeats.</div> : null}
            </div>
          </section>

          <section className="panel rules-panel">
            <div className="panel-header compact-heading"><div><p className="eyebrow"><ShieldCheck size={14} /> Rules</p><h3>Before you join</h3></div></div>
            <ol>{rules.map((rule) => <li key={rule}>{rule}</li>)}</ol>
            {!rules.length ? <p className="supporting-copy">The owner has not published server rules yet.</p> : null}
          </section>

          <section className="profile-social-proof">
            <div><Heart size={16} /><strong>{server._count.likes}</strong><span>likes</span></div>
            <div><Star size={16} /><strong>{server._count.favorites}</strong><span>favorites</span></div>
            <div><Users size={16} /><strong>{server._count.sessions}</strong><span>sessions</span></div>
          </section>
        </aside>
      </div>
    </main>
  );
}
