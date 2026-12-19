import net.minecraft.world.level.biome.*;
import net.minecraft.resources.ResourceKey;
import com.mojang.datafixers.util.Pair;
import java.lang.reflect.*;
import java.util.*;
import java.io.*;

public class Dump {
    static PrintWriter out;
    static Field psF, childF, valF;
    public static void main(String[] a) throws Exception {
        net.minecraft.SharedConstants.tryDetectVersion();
        net.minecraft.server.Bootstrap.bootStrap();
        OverworldBiomeBuilder b = new OverworldBiomeBuilder();
        Method m = OverworldBiomeBuilder.class.getDeclaredMethod("addBiomes", java.util.function.Consumer.class);
        m.setAccessible(true);
        List<Pair<Climate.ParameterPoint, ResourceKey<Biome>>> list = new ArrayList<>();
        m.invoke(b, (java.util.function.Consumer<Pair<Climate.ParameterPoint, ResourceKey<Biome>>>) list::add);
        Climate.ParameterList<ResourceKey<Biome>> pl = new Climate.ParameterList<>(list);
        Field tf = Climate.ParameterList.class.getDeclaredField("index"); tf.setAccessible(true);
        Object tree = tf.get(pl);
        Field rootF = tree.getClass().getDeclaredField("root"); rootF.setAccessible(true);
        Class<?> node = Class.forName("net.minecraft.world.level.biome.Climate$RTree$Node");
        psF = node.getDeclaredField("parameterSpace"); psF.setAccessible(true);
        childF = Class.forName("net.minecraft.world.level.biome.Climate$RTree$SubTree").getDeclaredField("children"); childF.setAccessible(true);
        valF = Class.forName("net.minecraft.world.level.biome.Climate$RTree$Leaf").getDeclaredField("value"); valF.setAccessible(true);
        out = new PrintWriter(new FileWriter(a[0]));
        // Preorder: id, params(7 pairs), first child id or biome
        List<Object> order = new ArrayList<>();
        pre(rootF.get(tree), order);
        Map<Object,Integer> ids = new IdentityHashMap<>();
        for (int i = 0; i < order.size(); i++) ids.put(order.get(i), i);
        for (Object n : order) {
            Climate.Parameter[] ps = (Climate.Parameter[]) psF.get(n);
            StringBuilder sb = new StringBuilder();
            for (Climate.Parameter p : ps) sb.append(p.min()).append(',').append(p.max()).append(',');
            if (n.getClass().getSimpleName().equals("Leaf")) sb.append("B:").append(((ResourceKey<?>) valF.get(n)).identifier().getPath());
            else { Object[] ch = (Object[]) childF.get(n); sb.append("C:").append(ids.get(ch[0])).append(':').append(ch.length); }
            out.println(sb);
        }
        out.close();
        System.out.println("entries " + list.size() + " nodes " + order.size());
    }
    static void pre(Object n, List<Object> order) throws Exception {
        order.add(n);
        if (!n.getClass().getSimpleName().equals("Leaf")) for (Object c : (Object[]) childF.get(n)) pre(c, order);
    }
}
