package cn.liaoning.gaokao.web;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import org.springframework.dao.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import java.util.*;
@RestControllerAdvice public class Errors {
 @ExceptionHandler(Api.Failure.class) public ResponseEntity<?> business(Api.Failure e,HttpServletRequest r){return error(e.status,e.code,e.getMessage(),r);}
 @ExceptionHandler(DuplicateKeyException.class) public ResponseEntity<?> duplicate(Exception e,HttpServletRequest r){return error(409,"DUPLICATE","记录已存在，请刷新后重试",r);}
 @ExceptionHandler(DataAccessResourceFailureException.class) public ResponseEntity<?> dependency(Exception e,HttpServletRequest r){return error(503,"DATA_UNAVAILABLE","资料服务暂时不可用，请稍后重试",r);}
 @ExceptionHandler({HttpMessageNotReadableException.class,org.springframework.web.bind.MissingServletRequestParameterException.class,org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class}) public ResponseEntity<?> invalid(Exception e,HttpServletRequest r){return error(422,"INVALID_REQUEST","请求字段格式不正确",r);}
 @ExceptionHandler(Exception.class) public ResponseEntity<?> unexpected(Exception e,HttpServletRequest r){System.err.println("Request "+r.getAttribute("requestId")+" failed: "+e.getClass().getSimpleName());Arrays.stream(e.getStackTrace()).filter(frame->frame.getClassName().startsWith("cn.liaoning.gaokao.")).limit(5).forEach(frame->System.err.println("  at "+frame));return error(500,"SERVER_ERROR","暂时无法完成，请稍后重试",r);}
 private ResponseEntity<?> error(int status,String code,String message,HttpServletRequest r){return ResponseEntity.status(status).body(Map.of("error",Map.of("code",code,"message",message),"meta",Api.meta(r)));}
}
