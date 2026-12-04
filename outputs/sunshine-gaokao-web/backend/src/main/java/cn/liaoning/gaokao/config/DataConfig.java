package cn.liaoning.gaokao.config;
import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.zaxxer.hikari.*;
import org.apache.ibatis.session.SqlSessionFactory;
import org.flywaydb.core.Flyway;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.annotation.MapperScan;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import javax.sql.DataSource;
@Configuration @EnableTransactionManagement @MapperScan("cn.liaoning.gaokao.mapper")
@ComponentScan("cn.liaoning.gaokao.service")
public class DataConfig {
 @Bean(destroyMethod="close") public HikariDataSource dataSource(){
  String password=System.getenv("GK_DB_PASSWORD");if(password==null||password.isBlank())throw new IllegalStateException("Set GK_DB_PASSWORD before starting the database connection");
  if("production".equals(System.getenv("GK_MODE"))){
   String url=System.getenv("GK_DB_URL"),user=System.getenv("GK_DB_USER");
   if(url==null||url.isBlank()||user==null||user.isBlank()||"root".equalsIgnoreCase(user))
    throw new IllegalStateException("Production requires an explicit GK_DB_URL and a dedicated GK_DB_USER");
  }
  HikariConfig c=new HikariConfig();c.setJdbcUrl(System.getenv().getOrDefault("GK_DB_URL","jdbc:mysql://127.0.0.1:3306/liaoning_gaokao_dev?connectionTimeZone=Asia/Shanghai&useUnicode=true&characterEncoding=UTF-8"));
  c.setUsername(System.getenv().getOrDefault("GK_DB_USER","gaokao_web_app"));c.setPassword(password);c.setMaximumPoolSize(8);c.setMinimumIdle(1);c.setConnectionTimeout(5000);return new HikariDataSource(c);
 }
 @Bean public Flyway flyway(DataSource ds){Flyway f=Flyway.configure().dataSource(ds).locations("classpath:db/migration").validateOnMigrate(true).load();f.migrate();return f;}
 @Bean @DependsOn("flyway") public SqlSessionFactory sqlSessionFactory(DataSource ds)throws Exception{SqlSessionFactoryBean b=new SqlSessionFactoryBean();b.setDataSource(ds);org.apache.ibatis.session.Configuration c=new org.apache.ibatis.session.Configuration();c.setMapUnderscoreToCamelCase(true);c.setCallSettersOnNulls(true);b.setConfiguration(c);return b.getObject();}
 @Bean public DataSourceTransactionManager transactionManager(DataSource ds){return new DataSourceTransactionManager(ds);}
 @Bean public ObjectMapper json(){return new ObjectMapper().registerModule(new JavaTimeModule()).disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS).setTimeZone(java.util.TimeZone.getTimeZone("Asia/Shanghai"));}
}
