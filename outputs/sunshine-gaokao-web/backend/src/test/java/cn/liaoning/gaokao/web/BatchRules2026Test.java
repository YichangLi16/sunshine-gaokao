package cn.liaoning.gaokao.web;

import static org.junit.jupiter.api.Assertions.*;
import java.util.List;
import org.junit.jupiter.api.Test;

class BatchRules2026Test {
    @Test void checksPublishedOverlapGroupsByRound() {
        for(var pair:List.of(List.of("earlyA0","artEarly0"),List.of("earlyB0","sport0"),
                List.of("earlyA1","earlyB1"),List.of("regular0","art1"),
                List.of("regular1","sportVoc0"),List.of("regular2","sportVoc1"),List.of("team0","earlyA1"))) {
            assertEquals(1,BatchRules2026.conflicts(pair).size(),pair.toString());
        }
        assertTrue(BatchRules2026.conflicts(List.of("regular0","art0")).isEmpty());
        assertTrue(BatchRules2026.conflicts(List.of("team0","sport0")).isEmpty());
        assertEquals(1,BatchRules2026.conflicts(List.of("art0","sport0","sport0")).size());
        assertThrows(Api.Failure.class,()->BatchRules2026.conflicts(List.of("sport2")));
    }
}
