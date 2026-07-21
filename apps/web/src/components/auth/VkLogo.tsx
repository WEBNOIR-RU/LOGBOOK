import vkLogo from "../../assets/brands/vk-logo.png";

interface VkLogoProps {
  className?: string;
  alt?: string;
}

/** Official VK brand mark for auth buttons and linked-account rows. */
export function VkLogo({ className = "h-5 w-5", alt = "" }: VkLogoProps) {
  return (
    <img
      src={vkLogo}
      alt={alt}
      className={`shrink-0 object-contain ${className}`}
      draggable={false}
    />
  );
}
