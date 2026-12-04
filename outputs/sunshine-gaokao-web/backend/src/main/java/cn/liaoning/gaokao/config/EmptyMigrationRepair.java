package cn.liaoning.gaokao.config;
import org.flywaydb.core.Flyway;
/** Explicit development-only repair; refuses databases containing business records. */
public final class EmptyMigrationRepair {
 public static void run()throws Exception{try(var ds=new DataConfig().dataSource();var c=ds.getConnection()){
  if(!"liaoning_gaokao_dev".equals(c.getCatalog()))throw new IllegalStateException("Only the isolated development database can be repaired");
  try(var tables=c.getMetaData().getTables(c.getCatalog(),null,"%",new String[]{"TABLE"})){while(tables.next()){String table=tables.getString("TABLE_NAME");if(table.equals("flyway_schema_history"))continue;if(!table.matches("[a-z_]+"))throw new IllegalStateException("Unexpected table name");try(var s=c.createStatement();var result=s.executeQuery("SELECT COUNT(*) FROM `"+table+"`")){result.next();if(result.getLong(1)!=0)throw new IllegalStateException("Database contains business records; repair refused");}}}
  Flyway.configure().dataSource(ds).locations("classpath:db/migration").load().repair();
 }}
}
