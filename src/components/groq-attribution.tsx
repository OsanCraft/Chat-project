import { useTheme } from "next-themes";
import Image from "next/image";

/** Small "powered by" badge shown under the chat. Swap the artwork freely. */
export function GroqAttribution() {
	const { theme } = useTheme(); // Get the current theme

	// Select the image based on the theme
	const imageSrc = theme === "dark" ? "/pbg-white.png" : "/pbg-color.png";
	return (
		<div className="flex justify-center items-center py-4">
			<Image src={imageSrc} alt="Powered by Groq" width={100} height={100} />
		</div>
	);
}
