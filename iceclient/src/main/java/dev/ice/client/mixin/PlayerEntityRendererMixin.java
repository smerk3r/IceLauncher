package dev.ice.client.mixin;

import dev.ice.client.VerifiedBadge;
import net.minecraft.client.render.command.OrderedRenderCommandQueue;
import net.minecraft.client.render.entity.PlayerEntityRenderer;
import net.minecraft.client.render.entity.state.PlayerEntityRenderState;
import net.minecraft.client.render.state.CameraRenderState;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.text.Text;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(PlayerEntityRenderer.class)
public abstract class PlayerEntityRendererMixin {
    @Inject(method = "renderLabelIfPresent", at = @At("HEAD"))
    private void iceclient$addWinterBadge(
            PlayerEntityRenderState state,
            MatrixStack matrices,
            OrderedRenderCommandQueue queue,
            CameraRenderState cameraState,
            CallbackInfo ci
    ) {
        if (state.playerName == null || !VerifiedBadge.isVerifiedName(state.playerName.getString())) {
            return;
        }

        Text baseName = state.displayName != null ? state.displayName : state.playerName;
        state.displayName = VerifiedBadge.decorate(baseName);
        state.playerName = VerifiedBadge.decorate(state.playerName);
    }
}
