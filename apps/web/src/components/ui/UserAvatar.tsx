import { useEffect, useState } from "react";
import type { User } from "../../types";
import { getUserInitials } from "../../lib/userInitials";

interface UserAvatarProps {
  user: Pick<User, "avatarUrl" | "givenName" | "surname" | "fullName" | "name">;
  className?: string;
  imgClassName?: string;
  initialsClassName?: string;
  alt?: string;
}

/**
 * Profile photo with initials fallback when URL is empty or the image fails.
 */
export function UserAvatar({
  user,
  className = "",
  imgClassName = "h-full w-full object-cover",
  initialsClassName = "text-xs font-bold",
  alt = "",
}: UserAvatarProps) {
  const [failed, setFailed] = useState(false);
  const avatarUrl = user.avatarUrl?.trim() ?? "";
  const showImage = Boolean(avatarUrl) && !failed;
  const initials = getUserInitials(user);

  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  if (showImage) {
    return (
      <img
        src={avatarUrl}
        alt={alt}
        className={`${imgClassName} ${className}`.trim()}
        onError={() => setFailed(true)}
        decoding="async"
      />
    );
  }

  return (
    <span className={`${initialsClassName} ${className}`.trim()} aria-hidden={alt ? undefined : true}>
      {initials}
    </span>
  );
}
