/** A text a person wrote, with its web addresses as links; line breaks are kept. */
export function LinkedText({ text }: { text: string }) {
  // split on a capture group: every second part is an address, without the full stop or bracket after it
  return (
    <span dir="auto" className="block whitespace-pre-line [overflow-wrap:anywhere]">
      {text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]])/i).map((part, index) =>
        index % 2 ? (
          <a key={index} href={part} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </span>
  )
}
