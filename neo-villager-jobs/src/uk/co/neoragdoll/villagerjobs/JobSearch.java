package uk.co.neoragdoll.villagerjobs;

import java.util.function.Predicate;
import net.minecraft.core.Holder;
import net.minecraft.world.entity.ai.village.poi.PoiType;

/** Marks a villager's search for a job, because beds and bells are looked for by the same code. */
public record JobSearch(Predicate<Holder<PoiType>> wanted) implements Predicate<Holder<PoiType>> {
    @Override
    public boolean test(Holder<PoiType> type) {
        return wanted.test(type);
    }
}
