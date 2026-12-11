/**
 * A JSON-LD block. React escapes text children but not the raw HTML set here,
 * so `<` is escaped too: a value that contained `</script>` cannot end the tag.
 */
export default function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
