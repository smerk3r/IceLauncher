package dev.ice.client.mixin;

import dev.ice.client.VerifiedBadge;
import net.minecraft.client.gui.hud.PlayerListHud;
import net.minecraft.client.network.PlayerListEntry;
import net.minecraft.text.Text;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(PlayerListHud.class)
public abstract class PlayerListHudMixin {
    @Inject(method = "getPlayerName", at = @At("RETURN"), cancellable = true)
    private void iceclient$addWinterBadge(
            PlayerListEntry entry,
            CallbackInfoReturnable<Text> cir
    ) {
        if (entry != null && VerifiedBadge.isVerifiedName(entry.getProfile().getName())) {
            cir.setReturnValue(VerifiedBadge.decorate(cir.getReturnValue()));
        }
    }
}
