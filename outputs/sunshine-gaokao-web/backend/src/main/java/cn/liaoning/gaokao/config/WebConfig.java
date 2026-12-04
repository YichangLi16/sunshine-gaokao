package cn.liaoning.gaokao.config;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.annotation.*;
import org.springframework.web.servlet.config.annotation.*;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import java.util.List;
@Configuration @EnableWebMvc @Import(DataConfig.class) @ComponentScan("cn.liaoning.gaokao.web")
public class WebConfig implements WebMvcConfigurer {
 @Bean public ServerArtifact serverArtifact() throws Exception { return ServerArtifact.running(); }
 private final ObjectMapper json;public WebConfig(ObjectMapper json){this.json=json;}
 @Override public void extendMessageConverters(List<HttpMessageConverter<?>> converters){for(var converter:converters)if(converter instanceof MappingJackson2HttpMessageConverter c)c.setObjectMapper(json);}
}
