package uk.co.neoragdoll.villagerjobs;

import net.minecraft.world.level.gamerules.GameRule;

/** The gamerule villager_job_radius, made in GameRulesMixin. */
public final class JobRadius {
    /** How far villagers look in normal Minecraft. */
    public static final int NORMAL = 48;
    public static final int DEFAULT = 5;

    public static GameRule<Integer> rule;

    private JobRadius() {
    }
}
