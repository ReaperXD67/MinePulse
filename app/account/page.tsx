import Link from "next/link";
import { redirect } from "next/navigation";
import { Coins, ExternalLink, Heart, PackageCheck, RadioTower, ReceiptText, Server, ShieldCheck, Timer } from "lucide-react";
import { OwnerConsole } from "@/components/OwnerConsole";
import { ProfileForm } from "@/components/ProfileForm";
import { MinecraftLinkPanel } from "@/components/MinecraftLinkPanel";
import { FriendPanel } from "@/components/FriendPanel";
import { DailyRewardPanel } from "@/components/DailyRewardPanel";
import { SecurityPanel } from "@/components/SecurityPanel";
import { currentAuthContext, listActiveSessions } from "@/lib/auth";
import { minutesLabel, money, points, shortDate } from "@/lib/format";
import { bankDetails } from "@/lib/manual-orders";
import { ownerServerInclude, serializeOwnerServers } from "@/lib/owner-server-view";
import { prisma } from "@/lib/prisma";
import { serverJoinAddress } from "@/lib/server-address";
import { safeMediaPath } from "@/lib/server-profile";
import { serverNowMs } from "@/lib/server-time";
import { PurchaseStatus } from "@/lib/generated/prisma/client";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const auth = await currentAuthContext();
  if (!auth) {
    redirect("/login");
  }
  const user = auth.user;
  const renderedAt = serverNowMs();
  const activeAuthSessions = await listActiveSessions(user.id, auth.sessionId);

  const [profile, purchases, pendingPurchaseCount, sessions, favorites, ledger, servers, billing, tickets, friendships, pointPackages, premiumTiers] =
    await Promise.all([
      prisma.user.findUnique({ where: { id: user.id } }),
      prisma.purchase.findMany({
        where: { buyerId: user.id },
        include: { server: true, item: true },
        orderBy: { createdAt: "desc" },
        take: 20
      }),
      prisma.purchase.count({
        where: {
          buyerId: user.id,
          status: { in: [PurchaseStatus.PENDING, PurchaseStatus.PROCESSING] }
        }
      }),
      prisma.serverSession.findMany({
        where: { userId: user.id },
        include: { server: true },
        orderBy: { lastHeartbeatAt: "desc" },
        take: 8
      }),
      prisma.favorite.findMany({
        where: { userId: user.id },
        include: { server: true },
        orderBy: { createdAt: "desc" },
        take: 8
      }),
      prisma.pointLedger.findMany({
        where: { userId: user.id },
        include: { server: true },
        orderBy: { createdAt: "desc" },
        take: 10
      }),
      prisma.server.findMany({
        where: { ownerId: user.id, status: { not: "REMOVED" } },
        include: ownerServerInclude,
        orderBy: { createdAt: "desc" }
      }),
      prisma.billingLedger.aggregate({ where: { ownerId: user.id }, _sum: { moneyCents: true, bonusPoints: true } }),
      prisma.supportTicket.findMany({
        where: { requesterId: user.id },
        include: { server: true },
        orderBy: { updatedAt: "desc" },
        take: 8
      }),
      prisma.friendship.findMany({
        where: { userId: user.id },
        include: {
          friend: {
            select: {
              id: true,
              username: true,
              level: true,
              minecraftName: true,
              avatarUrl: true,
              sessions: {
                include: { server: { select: { name: true, slug: true } } },
                orderBy: { lastHeartbeatAt: "desc" },
                take: 1
              }
            }
          }
        },
        orderBy: { createdAt: "desc" }
      }),
      prisma.pointPackage.findMany({
        where: { active: true },
        orderBy: { sortOrder: "asc" },
        select: { id: true, code: true, label: true, points: true, priceCents: true }
      }),
      prisma.premiumTier.findMany({
        where: { active: true },
        orderBy: { priority: "desc" },
        select: { id: true, code: true, name: true, priceCents: true, durationDays: true }
      })
    ]);

  const totalPlay = sessions.reduce((sum, session) => sum + session.activeSeconds, 0);
  const campaignCredits = servers.reduce((sum, server) => sum + server.pointPool, 0);
  const friendRows = friendships.map((link) => {
    const latest = link.friend.sessions[0];
    const online = Boolean(
      latest?.status === "ACTIVE" && renderedAt - latest.lastHeartbeatAt.getTime() <= 120000
    );

    return {
      id: link.friend.id,
      username: link.friend.username,
      level: link.friend.level,
      minecraftName: link.friend.minecraftName,
      avatarUrl: link.friend.avatarUrl,
      online,
      lastSeenAt: latest?.lastHeartbeatAt.toISOString() ?? null,
      serverName: latest?.server.name ?? null,
      serverSlug: latest?.server.slug ?? null
    };
  });
  const initials = (profile?.username || user.username)
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <main className="container dashboard account-page">
      <section className="account-hero">
        <div className="profile-avatar" style={safeMediaPath(profile?.avatarUrl) ? { backgroundImage: `url(${safeMediaPath(profile?.avatarUrl)})` } : undefined}>
          {!safeMediaPath(profile?.avatarUrl) ? initials : null}
        </div>
        <div className="account-identity">
          <p className="eyebrow"><ShieldCheck size={14} /> Unified member profile</p>
          <h1>{profile?.username || user.username}</h1>
          <p>{profile?.bio || "Play, earn, build a community, or launch your own server from one account."}</p>
          <div className="inline-actions">
            <span className="badge"><Coins size={13} /> {points(profile?.walletPoints ?? 0)} earned</span>
            <span className="badge"><RadioTower size={13} /> {points(campaignCredits)} campaign credits</span>
            <Link className="ghost-button" href={`/members/${user.id}`}><ExternalLink size={15} /> Public profile</Link>
          </div>
        </div>
        <nav className="account-nav" aria-label="Account sections">
          <a href="#overview">Overview</a>
          <a href="#security">Security</a>
          <a href="#friends">Friends</a>
          <a href="#servers">Servers</a>
          <a href="#support">Support</a>
        </nav>
      </section>

      <section className="metrics-row" id="overview">
        <div className="stat-tile" style={{ "--accent": "var(--lime)" } as React.CSSProperties}>
          <span>Earned points</span>
          <strong>{points(profile?.walletPoints ?? 0)}</strong>
          <small>Spend only on server items</small>
        </div>
        <div className="stat-tile" style={{ "--accent": "var(--cyan)" } as React.CSSProperties}>
          <span>Campaign credits</span>
          <strong>{points(campaignCredits)}</strong>
          <small>Fund player rewards only</small>
        </div>
        <div className="stat-tile" style={{ "--accent": "var(--gold)" } as React.CSSProperties}>
          <span>Verified play</span>
          <strong>{minutesLabel(totalPlay)}</strong>
          <small>AFK time excluded</small>
        </div>
        <div className="stat-tile" style={{ "--accent": "var(--rose)" } as React.CSSProperties}>
          <span>Your servers</span>
          <strong>{servers.length}</strong>
          <small>{money(billing._sum.moneyCents ?? 0)} funded</small>
        </div>
      </section>

      <DailyRewardPanel
        renderedAt={renderedAt}
        walletPoints={profile?.walletPoints ?? 0}
        level={profile?.level ?? 0}
        lifetimeEarnedPoints={profile?.lifetimeEarnedPoints ?? 0}
        lastDailyClaimAt={profile?.lastDailyClaimAt?.toISOString() ?? null}
      />

      <section className="dashboard-grid account-overview-grid">
        <div className="panel">
          <div className="panel-header compact-heading">
            <div><p className="eyebrow"><ReceiptText size={14} /> Activity</p><h2>Recent purchases</h2></div>
          </div>
          {pendingPurchaseCount ? (
            <div className="purchase-help">
              <PackageCheck size={19} aria-hidden="true" />
              <div>
                <strong>{pendingPurchaseCount} {pendingPurchaseCount === 1 ? "delivery is" : "deliveries are"} waiting</strong>
                <p>Items stay with the server where you bought them. Join that address, log in, then run <code>/receive</code>. You can keep 10 waiting per server; anything unclaimed for 30 days is refunded.</p>
              </div>
            </div>
          ) : null}
          <div className="activity-list">
            {purchases.map((purchase) => {
              const joinAddress = serverJoinAddress(purchase.server.host, purchase.server.port);
              return (
                <div className="activity-row purchase-activity-row" key={purchase.id}>
                  <div className="purchase-activity-main">
                    <strong>{purchase.item.name}</strong>
                    <span><Link href={`/servers/${purchase.server.slug}`}>{purchase.server.name}</Link> / {shortDate(purchase.createdAt)}</span>
                    {purchase.status === "PENDING" ? (
                      <small>Join <code>{joinAddress}</code>, log in, then use <code>/receive</code>.</small>
                    ) : purchase.status === "PROCESSING" ? (
                      <small>The server reserved this delivery. If it remains here, join <code>{joinAddress}</code> and use <code>/receive</code>.</small>
                    ) : purchase.status === "FAILED" || purchase.status === "REFUNDED" ? (
                      <small>Delivery did not complete; your points were refunded.</small>
                    ) : (
                      <small>Delivered in game.</small>
                    )}
                  </div>
                  <span className={`status-pill status-${purchase.status.toLowerCase()}`}>{purchase.status === "PROCESSING" ? "DELIVERING" : purchase.status}</span>
                </div>
              );
            })}
            {!purchases.length ? <div className="empty-state compact-empty">Your item purchases will appear here.</div> : null}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header compact-heading">
            <div><p className="eyebrow"><Coins size={14} /> Earned wallet</p><h2>Point ledger</h2></div>
          </div>
          <div className="activity-list">
            {ledger.map((entry) => (
              <div className="activity-row" key={entry.id}>
                <div><strong>{entry.note}</strong><span>{entry.server?.name || "KarixMC"} / {shortDate(entry.createdAt)}</span></div>
                <span className={entry.amountPoints >= 0 ? "amount-positive" : "amount-negative"}>
                  {entry.amountPoints > 0 ? "+" : ""}{points(entry.amountPoints)}
                </span>
              </div>
            ))}
            {!ledger.length ? <div className="empty-state compact-empty">Verified rewards will build your ledger.</div> : null}
          </div>
        </div>
      </section>

      <section className="dashboard-grid account-overview-grid">
        <div className="panel">
          <div className="panel-header compact-heading">
            <div><p className="eyebrow"><Timer size={14} /> Verification</p><h2>Recent play</h2></div>
          </div>
          <div className="activity-list">
            {sessions.map((session) => (
              <div className="activity-row" key={session.id}>
                <div><strong>{session.server.name}</strong><span>{minutesLabel(session.activeSeconds)} active / {minutesLabel(session.afkSeconds)} AFK</span></div>
                <span className="amount-positive">+{points(session.rewardedPoints)}</span>
              </div>
            ))}
            {!sessions.length ? <div className="empty-state compact-empty">Connect Minecraft to begin verified play.</div> : null}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header compact-heading">
            <div><p className="eyebrow"><Heart size={14} /> Saved</p><h2>Favorite servers</h2></div>
          </div>
          <div className="activity-list">
            {favorites.map((favorite) => (
              <Link className="activity-row" href={`/servers/${favorite.server.slug}`} key={favorite.id}>
                <div><strong>{favorite.server.name}</strong><span className="mono">{serverJoinAddress(favorite.server.host, favorite.server.port)}</span></div>
                <ExternalLink size={16} />
              </Link>
            ))}
            {!favorites.length ? <div className="empty-state compact-empty">Favorite a server to keep it close.</div> : null}
          </div>
        </div>
      </section>

      <section className="panel profile-editor-panel">
        <ProfileForm
          username={profile?.username || user.username}
          minecraftName={profile?.minecraftName || null}
          friendsPrivate={profile?.friendsPrivate ?? false}
          bio={profile?.bio || ""}
          avatarUrl={profile?.avatarUrl || null}
        />
        <MinecraftLinkPanel minecraftName={profile?.minecraftName || null} isLinked={Boolean(profile?.minecraftUuid)} />
      </section>

      <SecurityPanel
        initialSessions={activeAuthSessions.map((session) => ({
          ...session,
          createdAt: session.createdAt.toISOString(),
          lastSeenAt: session.lastSeenAt.toISOString(),
          expiresAt: session.expiresAt.toISOString()
        }))}
      />

      <section id="friends">
        <FriendPanel friends={friendRows} />
      </section>

      <section id="servers" className="section-heading-block">
        <div><p className="eyebrow"><Server size={14} /> Creator studio</p><h2>Your servers</h2></div>
        <p>Any member can publish a server. Campaign credits and earned points remain separate.</p>
      </section>

      <OwnerConsole
        accountIdentifier={user.username}
        bank={bankDetails()}
        appBaseUrl={process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}
        campaignPackages={pointPackages}
        discordUrl={process.env.NEXT_PUBLIC_DISCORD_URL || "/plugin#support"}
        premiumTiers={premiumTiers}
        servers={await serializeOwnerServers(servers)}
      />

      <section className="panel" id="support">
        <div className="panel-header compact-heading">
          <div><p className="eyebrow"><RadioTower size={14} /> Support</p><h2>Your requests</h2></div>
          <span className="badge">{tickets.length} recent</span>
        </div>
        <div className="activity-list">
          {tickets.map((ticket) => (
            <div className="activity-row" key={ticket.id}>
              <div><strong>{ticket.subject}</strong><span>{ticket.server.name} / {ticket.ownerNote || "Waiting for server staff"}</span></div>
              <span className={`status-pill status-${ticket.status.toLowerCase()}`}>{ticket.status.replace("_", " ")}</span>
            </div>
          ))}
          {!tickets.length ? <div className="empty-state compact-empty">Support requests from server profiles will appear here.</div> : null}
        </div>
      </section>
    </main>
  );
}
