import net.minecraft.world.level.levelgen.structure.placement.*;
import net.minecraft.core.registries.Registries;
import net.minecraft.core.*;
import net.minecraft.world.level.levelgen.structure.*;
public class Camp {
    public static void main(String[] a) throws Exception {
        net.minecraft.SharedConstants.tryDetectVersion();
        net.minecraft.server.Bootstrap.bootStrap();
        HolderLookup.Provider lookup = net.minecraft.data.registries.VanillaRegistries.createWorldLookup();
        var sets = lookup.lookupOrThrow(Registries.STRUCTURE_SET);
        long seed = Long.parseLong(a[0]);
        for (var ref : sets.listElements().toList()) {
            if (!ref.key().identifier().getPath().equals("abandoned_camp")) continue;
            RandomSpreadStructurePlacement p = (RandomSpreadStructurePlacement) ref.value().placement();
            for (int rz = -2; rz <= 2; rz++) for (int rx = -2; rx <= 2; rx++) {
                var c = p.getPotentialStructureChunk(seed, rx * 37, rz * 37);
                System.out.println("CAMP " + c.x() + " " + c.z());
            }
        }
    }
}
