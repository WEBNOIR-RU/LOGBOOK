interface LogbookLogoProps {
  className?: string;
}

export function LogbookLogo({ className = "w-5 h-5" }: LogbookLogoProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="2" width="18" height="20" rx="3" fill="currentColor" />
      <path
        d="M8 7h8M8 11h8M8 15h5"
        stroke="white"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="17.5" cy="17.5" r="2" fill="#3B82F6" />
    </svg>
  );
}
