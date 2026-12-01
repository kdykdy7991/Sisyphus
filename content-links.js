export const idPattern = /^[a-z0-9][a-z0-9-]*$/;
export const docHref = (id) => "#/doc/" + id;

// Bare IDs and ID.md are supported for links in existing notes.
export function internalDocId(href) {
  return /^(?:#\/doc\/|\.\/)?([a-z0-9][a-z0-9-]*)(?:\.md)?$/.exec(href)?.[1];
}

export function publicAsset(href) {
  return /^\/(?:media|images)\/(?:[\w-]+\/)*[\w.-]+\.(?:png|jpe?g|gif|webp|svg|avif)$/i.test(href);
}

export const isAnswerHeading = (token) => token.type === "heading" && token.depth === 2 && token.text === "参考回答";
