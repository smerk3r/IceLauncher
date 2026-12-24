package dev.ice.launcher;

import javafx.application.Application;
import javafx.geometry.Insets;
import javafx.geometry.Pos;
import javafx.scene.Scene;
import javafx.scene.control.*;
import javafx.scene.layout.*;
import javafx.stage.Stage;
import java.nio.file.*;
import java.util.*;

public class IceLauncherApp extends Application {
    private final Path home = Path.of(System.getProperty("user.home"), ".ice", "instances", "default");
    private final ModManager mods = new ModManager(home.resolve("mods"));
    private final BorderPane root = new BorderPane();
    private final StackPane content = new StackPane();
    private Label status;
    @Override public void start(Stage stage) {
        try { Files.createDirectories(home.resolve("mods")); Files.createDirectories(home.resolve("config")); }
        catch (Exception e) { error("Could not create IceLauncher folders", e); }
        root.setLeft(sidebar()); root.setCenter(content); root.setTop(topbar()); root.setBottom(footer()); showHome();
        Scene scene = new Scene(root, 1120, 720);
        scene.getStylesheets().add(Objects.requireNonNull(getClass().getResource("/ice.css")).toExternalForm());
        stage.setTitle("IceLauncher"); stage.setMinWidth(900); stage.setMinHeight(600); stage.setScene(scene); stage.show();
    }
    private VBox sidebar() {
        VBox side = new VBox(10); side.getStyleClass().add("sidebar"); side.setPadding(new Insets(24,16,20,16));
        Label logo = new Label("❄  ICE LAUNCHER"); logo.getStyleClass().add("logo");
        Label sub = new Label("MINECRAFT CLIENT"); sub.getStyleClass().add("muted"); side.getChildren().addAll(logo,sub,new Separator());
        side.getChildren().addAll(nav("Overview",this::showHome),nav("Mods",this::showMods),nav("IceClient",this::showClient),nav("Settings",this::showSettings));
        Region spacer = new Region(); VBox.setVgrow(spacer,Priority.ALWAYS); Label ver = new Label("IceLauncher 0.1.0\nFabric • 1.21.11"); ver.getStyleClass().add("muted"); side.getChildren().addAll(spacer,ver); side.setPrefWidth(220); return side;
    }
    private Button nav(String name,Runnable action) { Button b=new Button(name); b.getStyleClass().add("nav-button"); b.setMaxWidth(Double.MAX_VALUE); b.setOnAction(e->action.run()); return b; }
    private HBox topbar() { HBox bar=new HBox(12); bar.setAlignment(Pos.CENTER_LEFT); bar.setPadding(new Insets(14,24,14,24)); Label t=new Label("ICE / CLIENT"); t.getStyleClass().add("muted"); Region gap=new Region(); HBox.setHgrow(gap,Priority.ALWAYS); Label profile=new Label("●  Local profile"); profile.getStyleClass().add("profile-chip"); bar.getChildren().addAll(t,gap,profile); return bar; }
    private HBox footer() { HBox bar=new HBox(); bar.setPadding(new Insets(10,20,10,20)); status=new Label("Ready"); status.getStyleClass().add("muted"); bar.getChildren().add(status); return bar; }
    private VBox page(String title,String desc) { VBox p=new VBox(14); p.setPadding(new Insets(28)); p.getStyleClass().add("page"); Label h=new Label(title); h.getStyleClass().add("page-title"); Label d=new Label(desc); d.getStyleClass().add("muted"); p.getChildren().addAll(h,d); return p; }
    private void showHome() {
        VBox p=page("Welcome to IceLauncher","Your Minecraft client, mods and settings in one place."); HBox hero=new HBox(22); hero.getStyleClass().add("hero"); hero.setAlignment(Pos.CENTER_LEFT);
        VBox info=new VBox(10); Label tag=new Label("ICE CLIENT  •  FABRIC 1.21.11"); tag.getStyleClass().add("accent-text"); Label h=new Label("Play without the clutter."); h.getStyleClass().add("hero-title"); Label d=new Label("Manage your client setup and jump into Minecraft."); d.getStyleClass().add("muted");
        Button play=new Button("▶   PLAY"); play.getStyleClass().add("primary-button"); play.setOnAction(e->status.setText("Minecraft launching is not available in this initial build.")); info.getChildren().addAll(tag,h,d,play); hero.getChildren().add(info);
        HBox cards=new HBox(14); cards.getChildren().addAll(card("MODS","Manage installed Fabric mods","Open Mods",this::showMods),card("ICECLIENT","Configure in-game modules","Open settings",this::showClient)); p.getChildren().addAll(hero,cards); content.getChildren().setAll(p);
    }
    private VBox card(String title,String desc,String action,Runnable run) { VBox c=new VBox(10); c.getStyleClass().add("panel"); Label t=new Label(title); t.getStyleClass().add("accent-text"); Label d=new Label(desc); d.getStyleClass().add("muted"); Button b=new Button(action); b.getStyleClass().add("secondary-button"); b.setOnAction(e->run.run()); c.getChildren().addAll(t,d,b); HBox.setHgrow(c,Priority.ALWAYS); c.setMaxWidth(Double.MAX_VALUE); return c; }
    private void showMods() {
        VBox p=page("Installed mods","Search, enable, disable or remove mods in this instance."); HBox tools=new HBox(10); TextField search=new TextField(); search.setPromptText("Search mods..."); Button refresh=new Button("Refresh"),folder=new Button("Open Mods Folder"); tools.getChildren().addAll(search,refresh,folder);
        VBox list=new VBox(8); ScrollPane scroll=new ScrollPane(list); scroll.setFitToWidth(true); VBox.setVgrow(scroll,Priority.ALWAYS);
        Runnable reload=()->{ list.getChildren().clear(); try { for(ModManager.ModFile mod:mods.list()) { if(!mod.name().toLowerCase(Locale.ROOT).contains(search.getText().toLowerCase(Locale.ROOT))) continue; HBox row=new HBox(12); row.getStyleClass().add("mod-row"); row.setAlignment(Pos.CENTER_LEFT); VBox labels=new VBox(4); Label name=new Label(mod.name()); name.getStyleClass().add("mod-name"); Label file=new Label(mod.fileName()); file.getStyleClass().add("muted"); labels.getChildren().addAll(name,file); Region gap=new Region(); HBox.setHgrow(gap,Priority.ALWAYS); Button toggle=new Button(mod.enabled()?"Disable":"Enable"); toggle.setOnAction(e->{try{mods.setEnabled(mod,!mod.enabled());reload.run();status.setText("Updated "+mod.name());}catch(Exception ex){error("Mod operation failed",ex);}}); Button del=new Button("Delete"); del.getStyleClass().add("danger-button"); del.setOnAction(e->{Alert a=new Alert(Alert.AlertType.CONFIRMATION,"Delete "+mod.fileName()+"?",ButtonType.CANCEL,ButtonType.OK); a.showAndWait().ifPresent(v->{if(v==ButtonType.OK)try{mods.delete(mod);reload.run();}catch(Exception ex){error("Delete failed",ex);}});}); row.getChildren().addAll(labels,gap,new Label(mod.enabled()?"ON":"OFF"),toggle,del); list.getChildren().add(row); } if(list.getChildren().isEmpty()) list.getChildren().add(new Label("No mods found. Put Fabric .jar files into this folder.")); } catch(Exception ex){error("Could not read mods folder",ex);} };
        search.textProperty().addListener((o,a,b)->reload.run()); refresh.setOnAction(e->reload.run()); folder.setOnAction(e->openPath(home.resolve("mods"))); p.getChildren().addAll(tools,scroll); content.getChildren().setAll(p); reload.run();
    }
    private void showClient() { VBox p=page("IceClient","In-game settings are opened with Right Shift."); for(String group:List.of("Visuals","Movement","Camera","Chat","HUD")){ TitledPane pane=new TitledPane(group,new Label("Configure "+group+" in the IceClient in-game screen.")); pane.setExpanded(false); p.getChildren().add(pane); } Button open=new Button("Open config folder"); open.setOnAction(e->openPath(home.resolve("config"))); p.getChildren().add(open); content.getChildren().setAll(p); }
    private void showSettings() { VBox p=page("Settings","Launcher storage and game profile."); p.getChildren().addAll(new Label("Game directory: "+home),new Label("Target: Minecraft Java 1.21.11 • Fabric • Java 21")); Button open=new Button("Open instance folder"); open.setOnAction(e->openPath(home)); p.getChildren().add(open); content.getChildren().setAll(p); }
    private void openPath(Path path) { try { Files.createDirectories(path); if(java.awt.Desktop.isDesktopSupported()) java.awt.Desktop.getDesktop().open(path.toFile()); } catch(Exception e){error("Could not open folder",e);} }
    private void error(String title,Exception e){new Alert(Alert.AlertType.ERROR,title+": "+e.getMessage()).showAndWait();}
    public static void main(String[] args){launch(args);}
}
