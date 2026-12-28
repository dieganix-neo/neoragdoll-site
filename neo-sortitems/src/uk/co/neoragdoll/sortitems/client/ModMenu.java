package uk.co.neoragdoll.sortitems.client;

import com.terraformersmc.modmenu.api.ConfigScreenFactory;
import com.terraformersmc.modmenu.api.ModMenuApi;

/** The settings button next to this mod in Mod Menu. Only loaded when Mod Menu is installed. */
public final class ModMenu implements ModMenuApi {
    @Override
    public ConfigScreenFactory<?> getModConfigScreenFactory() {
        return OpenSettings::new;
    }
}
