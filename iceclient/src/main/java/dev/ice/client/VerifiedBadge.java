package dev.ice.client;

import net.minecraft.text.Text;
import net.minecraft.util.Formatting;

/**
 * Adds the IceClient winter verification mark to the designated player name.
 */
public final class VerifiedBadge {
    private static final String VERIFIED_NAME = "ItzShadowIce";

    private VerifiedBadge() {
    }

    public static boolean isVerifiedName(String name) {
        return name != null && VERIFIED_NAME.equalsIgnoreCase(name);
    }

    public static Text decorate(Text original) {
        if (original == null) {
            return Text.empty();
        }
        if (original.getString().endsWith("❄")) {
            return original;
        }

        Text badge = Text.literal(" ❄")
                .styled(style -> style.withColor(Formatting.AQUA).withBold(true));
        return Text.empty().append(original).append(badge);
    }
}
