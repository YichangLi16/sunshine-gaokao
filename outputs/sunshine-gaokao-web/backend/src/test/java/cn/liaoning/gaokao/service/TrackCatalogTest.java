package cn.liaoning.gaokao.service;

import org.junit.jupiter.api.Test;
import java.io.IOException;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class TrackCatalogTest {
    @Test void checksThatParsedTablesMatchTheCurrentAttachments() throws Exception {
        var attachment = new TrackCatalog.Attachment("历史","https://example.org/plan.pdf","hash-a");
        var notice = new TrackCatalog.Notice("n","2026-07-19","剩余计划","艺术类",false,"https://example.org/n",List.of(attachment));
        var group = new TrackCatalog.Group("n","艺术类","历史类","艺术类本科批",attachment.url(),"hash-a",List.of(Map.of("count",1)));
        var stale = new TrackCatalog.Group("n","艺术类","历史类","艺术类本科批",attachment.url(),"hash-b",group.items());
        TrackCatalog.validateResources(List.of(notice),List.of(group));
        assertThrows(IOException.class,()->TrackCatalog.validateResources(List.of(notice),List.of()));
        assertThrows(IOException.class,()->TrackCatalog.validateResources(List.of(notice),List.of(stale)));
        assertThrows(IOException.class,()->TrackCatalog.validateResources(List.of(notice),List.of(group,group)));
    }
}
