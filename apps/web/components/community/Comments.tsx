import Link from 'next/link';
import { loadThread, timeAgo, type CommentNode } from '@/lib/community/comments';
import type { SessionUser } from '@/lib/community/session';
import { Avatar } from './Avatar';
import { CommentActions } from './CommentActions';
import { CommentForm } from './CommentForm';
import k from './kit.module.css';
import c from './comments.module.css';

function Comment({
  node,
  itemType,
  itemId,
  path,
  signedIn,
}: {
  node: CommentNode;
  itemType: string;
  itemId: string;
  path: string;
  signedIn: boolean;
}) {
  const removed = node.status === 'removed';
  return (
    <li className={c.comment} id={`comment-${node.id}`}>
      <article aria-label={removed ? 'Deleted comment' : `Comment by ${node.author.name}`}>
        {removed ? (
          <p className={`${k.muted} ${c.removed}`}>This comment was deleted.</p>
        ) : (
          <>
            <header className={c.meta}>
              <Avatar name={node.author.name} url={node.author.avatarUrl} size={32} />
              {node.author.handle ? (
                <Link href={`/@${node.author.handle}`} className={c.author}>
                  {node.author.name}
                </Link>
              ) : (
                <span className={c.author}>{node.author.name}</span>
              )}
              <time dateTime={node.createdAt} className={c.time}>
                {timeAgo(node.createdAt)}
                {node.edited ? ' · edited' : ''}
              </time>
              {node.status === 'hidden' ? (
                <span className={k.pillMuted}>Hidden by a curator</span>
              ) : null}
            </header>
            <p className={c.body}>{node.body}</p>
            <CommentActions
              comment={{ id: node.id, body: node.body, mine: node.mine, status: node.status }}
              itemType={itemType}
              itemId={itemId}
              path={path}
              signedIn={signedIn}
              canReply={node.depth < 4}
              authorName={node.author.name}
            />
          </>
        )}
      </article>
      {node.replies.length ? (
        <ol
          className={c.replies}
          aria-label={`Replies to ${removed ? 'a deleted comment' : node.author.name}`}
        >
          {node.replies.map((r) => (
            <Comment
              key={r.id}
              node={r}
              itemType={itemType}
              itemId={itemId}
              path={path}
              signedIn={signedIn}
            />
          ))}
        </ol>
      ) : null}
    </li>
  );
}

/**
 * Threaded comments for any item (P9-03): server-rendered thread, client form and actions.
 * Mount on a detail page: <Comments itemType="pattern" itemId={p.id} viewer={viewer} path={`/p/${p.slug}`} />
 */
export async function Comments({
  itemType,
  itemId,
  viewer,
  path,
  title = 'Comments',
}: {
  itemType: string;
  itemId: string;
  viewer: SessionUser | null;
  path: string;
  title?: string;
}) {
  const { nodes, total } = await loadThread(viewer, itemType, itemId);
  const headingId = `comments-${itemId}`;
  return (
    <section className={c.section} aria-labelledby={headingId}>
      <h2 id={headingId} className={k.h2}>
        {title} <span className={c.total}>{total}</span>
      </h2>
      {viewer ? (
        <CommentForm itemType={itemType} itemId={itemId} path={path} />
      ) : (
        <p className={k.notice}>
          <Link href={`/signin?next=${encodeURIComponent(path)}`}>Sign in</Link> to join the
          conversation. Be kind about people, honest about designs (
          <Link href="/guidelines">guidelines</Link>).
        </p>
      )}
      {nodes.length ? (
        <ol className={c.thread}>
          {nodes.map((n) => (
            <Comment
              key={n.id}
              node={n}
              itemType={itemType}
              itemId={itemId}
              path={path}
              signedIn={Boolean(viewer)}
            />
          ))}
        </ol>
      ) : (
        <p className={k.muted}>No comments yet. Say what works, or what you would change.</p>
      )}
    </section>
  );
}
