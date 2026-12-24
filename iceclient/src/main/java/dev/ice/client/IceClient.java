package dev.ice.client;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.text.Text;
import org.lwjgl.glfw.GLFW;

public class IceClient implements ClientModInitializer {
    private boolean wasDown;
    @Override public void onInitializeClient() {
        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            boolean down = GLFW.glfwGetKey(client.getWindow().getHandle(), GLFW.GLFW_KEY_RIGHT_SHIFT) == GLFW.GLFW_PRESS;
            if (down && !wasDown && client.currentScreen == null) client.setScreen(new IceScreen());
            wasDown = down;
        });
    }
    private static final class IceScreen extends Screen {
        protected IceScreen() { super(Text.literal("IceClient")); }
        @Override protected void init() {
            int cx = width / 2, cy = height / 2;
            addDrawableChild(ButtonWidget.builder(Text.literal("Visuals"), b -> {}).dimensions(cx - 150, cy - 72, 140, 30).build());
            addDrawableChild(ButtonWidget.builder(Text.literal("Movement"), b -> {}).dimensions(cx + 10, cy - 72, 140, 30).build());
            addDrawableChild(ButtonWidget.builder(Text.literal("Camera"), b -> {}).dimensions(cx - 150, cy - 30, 140, 30).build());
            addDrawableChild(ButtonWidget.builder(Text.literal("Chat"), b -> {}).dimensions(cx + 10, cy - 30, 140, 30).build());
            addDrawableChild(ButtonWidget.builder(Text.literal("HUD"), b -> {}).dimensions(cx - 150, cy + 12, 140, 30).build());
            addDrawableChild(ButtonWidget.builder(Text.literal("Done"), b -> close()).dimensions(cx + 10, cy + 12, 140, 30).build());
        }
        @Override public void render(net.minecraft.client.gui.DrawContext context, int mouseX, int mouseY, float delta) {
            renderBackground(context, mouseX, mouseY, delta);
            context.drawCenteredTextWithShadow(textRenderer, "ICECLIENT", width / 2, height / 2 - 115, 0x7BDCF5);
            context.drawCenteredTextWithShadow(textRenderer, "Right Shift  •  Client settings", width / 2, height / 2 - 96, 0xAAB8C0);
            super.render(context, mouseX, mouseY, delta);
        }
        @Override public boolean shouldPause() { return false; }
    }
}
