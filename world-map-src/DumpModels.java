import java.io.DataOutputStream;
import java.io.FileOutputStream;
import java.lang.reflect.Field;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import net.minecraft.client.model.geom.LayerDefinitions;
import net.minecraft.client.model.geom.ModelPart;
import net.minecraft.client.model.monster.blaze.BlazeModel;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
import org.joml.Matrix4f;
import org.joml.Vector3f;

/** Writes the shape of every mob, straight from the game, for build.py. One line per part:
 *  M name / P name pivotX pivotY pivotZ / Q x y z u v (four times). In sixteenths of a block, as the game keeps them. */
public class DumpModels {
    static StringBuilder out = new StringBuilder();
    static Field cubes, children;

    public static void main(String[] args) throws Exception {
        net.minecraft.SharedConstants.tryDetectVersion();
        net.minecraft.server.Bootstrap.bootStrap();
        cubes = ModelPart.class.getDeclaredField("cubes");
        children = ModelPart.class.getDeclaredField("children");
        cubes.setAccessible(true);
        children.setAccessible(true);
        Map<String, ModelPart> roots = new TreeMap<>();
        LayerDefinitions.createRoots().forEach((k, v) -> roots.put(k.model().getPath() + "#" + k.layer(), v.bakeRoot()));
        new BlazeModel(roots.get("blaze#main")).setupAnim(new LivingEntityRenderState());
        for (var e : roots.entrySet()) {
            out.append("M ").append(e.getKey()).append('\n');
            part("root", e.getValue(), new Matrix4f());
        }
        Files.writeString(Path.of(args[0]), out);
        System.exit(0);
    }

    @SuppressWarnings("unchecked")
    static void part(String name, ModelPart p, Matrix4f above) throws Exception {
        if (!p.visible) return;
        Matrix4f m = new Matrix4f(above).translate(p.x, p.y, p.z).rotateZYX(p.zRot, p.yRot, p.xRot).scale(p.xScale, p.yScale, p.zScale);
        Vector3f at = m.transformPosition(new Vector3f());
        out.append("P ").append(name).append(' ').append(at.x).append(' ').append(at.y).append(' ').append(at.z).append('\n');
        if (!p.skipDraw) for (ModelPart.Cube c : (List<ModelPart.Cube>) cubes.get(p)) for (var poly : c.polygons) {
            out.append('Q');
            for (var v : poly.vertices()) {
                Vector3f a = m.transformPosition(new Vector3f(v.x(), v.y(), v.z()));
                out.append(String.format(java.util.Locale.ROOT, " %.4f %.4f %.4f %.6f %.6f", a.x, a.y, a.z, v.u(), v.v()));
            }
            out.append('\n');
        }
        for (var e : new TreeMap<>((Map<String, ModelPart>) children.get(p)).entrySet()) part(name + "/" + e.getKey(), e.getValue(), m);
    }
}
