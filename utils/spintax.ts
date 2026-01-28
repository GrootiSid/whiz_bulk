
export function processSpintax(text: string): string {
  // Matches {variant1|variant2|variant3}
  const regex = /\{([^{}]+)\}/g;
  
  return text.replace(regex, (match, content) => {
    // If it contains | it's likely a spintax group
    if (content.includes('|')) {
      const variants = content.split('|');
      const randomIndex = Math.floor(Math.random() * variants.length);
      return variants[randomIndex];
    }
    // Otherwise keep it as is (might be a variable like {name} if not using {{}})
    // But our variables use {{ }}, so single { } usually implies spintax or error.
    // Let's assume user intends Spintax if using single braces with pipes.
    return match;
  });
}
