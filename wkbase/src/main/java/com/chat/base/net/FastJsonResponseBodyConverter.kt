package com.chat.base.net
import com.alibaba.fastjson.JSON
import com.alibaba.fastjson.JSONArray
import com.alibaba.fastjson.JSONObject
import com.chat.base.utils.DebugLogUtils
import okhttp3.ResponseBody
import retrofit2.Converter
import java.lang.reflect.ParameterizedType
import java.lang.reflect.Type
import java.lang.reflect.WildcardType

class FastJsonResponseBodyConverter<T>(
    private val type: Type
) : Converter<ResponseBody, T> {

    override fun convert(value: ResponseBody): T? {
        return try {
            value.use {
                val bodyString = value.string()
                DebugLogUtils.logNet("FastJsonConverter", "parse type=" + type + " body_len=" + bodyString.length)

                // 解包 data 字段
                val unwrappedString = unwrapDataField(bodyString)

                val result: T? = when (type) {
                    is Class<*> -> {
                        DebugLogUtils.logNet("FastJsonConverter", "branch=Class type=" + type.name)
                        val targetClass = type as Class<Any>
                        val trimmed = unwrappedString.trim()
                        // 如果 unwrap 出了数组（如 {data:[...]} → [...]），
                        // 目标类型是 BankCardListRsp 等普通类，先尝试直接用原始 body 解析为 targetClass
                        if (trimmed.startsWith("[")) {
                            DebugLogUtils.logNet("FastJsonConverter", "Class: unwrapped is array, try parseObject with original body as target type")
                            // 目标类型是 BankCardListRsp 等普通类（不是 List），
                            // 直接用 FastJSON 从原始 body 解析，FastJSON 会自动处理 {data:[...]} → BankCardListRsp
                            val r: T? = JSON.parseObject(bodyString, targetClass) as T?
                            if (r != null) {
                                DebugLogUtils.logNet("FastJsonConverter", "Class.parseObject(body) result=OK")
                            } else {
                                DebugLogUtils.logNet("FastJsonConverter", "Class.parseObject(body) result=NULL, try parseByReflection")
                                val injected = parseByReflection(bodyString, unwrappedString, targetClass)
                                if (injected != null) {
                                    DebugLogUtils.logNet("FastJsonConverter", "Class.parseByReflection result=OK")
                                    @Suppress("UNCHECKED_CAST")
                                    return@use injected as T
                                } else {
                                    DebugLogUtils.logNet("FastJsonConverter", "Class.parseByReflection result=NULL")
                                }
                            }
                            r
                        } else {
                            var r: T? = JSON.parseObject(unwrappedString, targetClass) as T?
                            if (r != null) {
                                DebugLogUtils.logNet("FastJsonConverter", "Class.parseObject result=OK")
                                // unwrap 后 innerObject 只有 data 部分，外层的 exist 等字段已丢失，
                                // 手动从原始 JSON 中补回这些字段（如 exist、status 等）。
                                injectSiblingFieldsFromOuter(r as Any, bodyString, targetClass)
                            } else {
                                DebugLogUtils.logNet("FastJsonConverter", "Class.parseObject result=NULL, try fallback")
                                val injected = parseByReflection(bodyString, unwrappedString, targetClass)
                                if (injected != null) {
                                    DebugLogUtils.logNet("FastJsonConverter", "Class.fallback result=OK")
                                    @Suppress("UNCHECKED_CAST")
                                    r = injected as T
                                }
                            }
                            r
                        }
                    }
                    is ParameterizedType -> {
                        val rawType = type.rawType as? Class<*>
                        if (rawType != null && rawType.name.startsWith("io.reactivex.rxjava3.core.Observable")) {
                            val actualType = extractFirstTypeArgument(type)
                            DebugLogUtils.logNet("FastJsonConverter", "branch=Observable actualType=" + actualType)
                            if (actualType != null) {
                                val trimmed = unwrappedString.trim()
                                // 处理纯数组响应：actualType 是 List.class 且响应以 [ 开头
                                if (trimmed.startsWith("[") && actualType is Class<*> && List::class.java.isAssignableFrom(actualType)) {
                                    // 从完整 ParameterizedType 中取元素类型
                                    val elementType = type.actualTypeArguments.firstOrNull()
                                    val elemClass = when (elementType) {
                                        is Class<*> -> elementType
                                        is ParameterizedType -> elementType.rawType as? Class<*>
                                        is WildcardType -> {
                                            val bounds = elementType.upperBounds
                                            if (bounds.isNotEmpty() && bounds[0] is Class<*>) bounds[0] as Class<*> else null
                                        }
                                        else -> null
                                    }
                                    if (elemClass != null) {
                                        val list: Any? = JSON.parseArray(unwrappedString, elemClass)
                                        DebugLogUtils.logNet("FastJsonConverter", "Observable.parseArray(List.class) result=" + (if (list == null) "NULL" else "OK, size=" + (list as? List<*>)?.size))
                                        if (list != null) {
                                            @Suppress("UNCHECKED_CAST")
                                            return@use list as T
                                        }
                                    }
                                } else if (actualType is Class<*>) {
                                    // 处理 BankCardListRsp 等普通类
                                    val trimmed = unwrappedString.trim()
                                    if (trimmed.startsWith("[")) {
                                        // unwrap 后是数组 → 从 BankCardListRsp.data 字段提取 List 的元素类型
                                        val dataField = (actualType as Class<Any>).declaredFields.firstOrNull { it.name == "data" }
                                        if (dataField != null) {
                                            val dataType = dataField.genericType as? ParameterizedType
                                            val elementType: Class<*>? = dataType?.actualTypeArguments?.firstOrNull()?.let { arg ->
                                                when (arg) {
                                                    is Class<*> -> arg
                                                    is ParameterizedType -> arg.rawType as? Class<*>
                                                    is WildcardType -> {
                                                        val bounds = arg.upperBounds
                                                        if (bounds.isNotEmpty() && bounds[0] is Class<*>) bounds[0] as Class<*> else null
                                                    }
                                                    else -> null
                                                }
                                            }
                                            if (elementType != null) {
                                                val list = JSON.parseArray(unwrappedString, elementType)
                                                DebugLogUtils.logNet("FastJsonConverter", "Observable.parseArray(array) result=" + (if (list == null) "NULL" else "OK, size=" + list.size))
                                                if (list != null) {
                                                    try {
                                                        val instance = (actualType as Class<Any>).getDeclaredConstructor().newInstance()
                                                        dataField.isAccessible = true
                                                        dataField.set(instance, list)
                                                        // 注入外层字段
                                                        val outerJson = JSON.parseObject(bodyString) ?: return@convert null
                                                        for (field in (actualType as Class<Any>).declaredFields) {
                                                            if (field.name != "data") {
                                                                try {
                                                                    field.isAccessible = true
                                                                    if (!field.type.isPrimitive && field.get(instance) != null) continue
                                                                    val jsonKey = field.getJSONFieldName()
                                                                    val fieldVal = outerJson.get(jsonKey)
                                                                    if (fieldVal != null) {
                                                                        field.set(instance, convertFastJsonValue(fieldVal, field.type))
                                                                    }
                                                                } catch (ignored: Exception) {}
                                                            }
                                                        }
                                                        DebugLogUtils.logNet("FastJsonConverter", "Observable.array wrapper result=OK")
                                                        @Suppress("UNCHECKED_CAST")
                                                        return@use instance as T
                                                    } catch (ignored: ReflectiveOperationException) {}
                                                }
                                            }
                                        }
                                    }
                                    // 普通对象响应
                                    val parsed: Any? = JSON.parseObject(unwrappedString, actualType)
                                    DebugLogUtils.logNet("FastJsonConverter", "Observable.parseObject result=" + (if (parsed == null) "NULL" else "OK"))
                                    if (parsed != null) {
                                        @Suppress("UNCHECKED_CAST")
                                        return@use parsed as T
                                    }
                                }
                            } else {
                                DebugLogUtils.logNet("FastJsonConverter", "actualType is null")
                            }
                        }
                        DebugLogUtils.logNet("FastJsonConverter", "branch=ParameterizedType rawType=" + rawType?.name)
                        val r = JSON.parseObject<T>(unwrappedString, type)
                        DebugLogUtils.logNet("FastJsonConverter", "ParameterizedType.parseObject result=" + (if (r == null) "NULL" else "OK"))
                        r
                    }
                    else -> {
                        DebugLogUtils.logNet("FastJsonConverter", "branch=else type=" + type.toString())
                        val r = JSON.parseObject<T>(unwrappedString, type)
                        DebugLogUtils.logNet("FastJsonConverter", "else.parseObject result=" + (if (r == null) "NULL" else "OK"))
                        r
                    }
                }
                DebugLogUtils.logNet("FastJsonConverter", "final result=" + (if (result == null) "NULL!" else "OK"))
                result
            }
        } catch (e: Exception) {
            val sw = java.io.StringWriter()
            e.printStackTrace(java.io.PrintWriter(sw))
            DebugLogUtils.logNet("FastJsonConverter", "EXCEPTION type=" + type + " msg=" + e.message + " stack=" + sw.toString().take(800))
            e.printStackTrace()
            null
        }
    }

    /**
     * 解包 data 字段。
     * - data 是 JSONObject 且响应没有 code+msg → 解包为内部对象
     * - data 是 JSONArray（{code,msg,data:[]}）→ 解包为数组字符串，供 Class 分支直接用 parseArray 解析
     * - data 是其他类型或响应含 code+msg → 保持原串
     */
    private fun unwrapDataField(bodyString: String): String {
        try {
            val jsonObj = JSON.parseObject(bodyString) ?: return bodyString
            if (!jsonObj.containsKey("data")) {
                DebugLogUtils.logNet("FastJsonConverter", "unwrap: no data field, keep original")
                return bodyString
            }
            val data = jsonObj.get("data")
            if (data == null) {
                DebugLogUtils.logNet("FastJsonConverter", "unwrap: data is null, keep original")
                return bodyString
            }
            val className = data::class.java.name
            DebugLogUtils.logNet("FastJsonConverter", "unwrap: data class=" + className)
            when (className) {
                "com.alibaba.fastjson.JSONObject" -> {
                    // data 是对象：仅当外层没有 code+msg 时解包
                    if (jsonObj.containsKey("code") && jsonObj.containsKey("msg")) {
                        DebugLogUtils.logNet("FastJsonConverter", "unwrap: has code+msg, keep original")
                        return bodyString
                    }
                    val unwrapped = data.toString()
                    DebugLogUtils.logNet("FastJsonConverter", "unwrap: JSONObject extracted, len=" + unwrapped.length)
                    return unwrapped
                }
                "com.alibaba.fastjson.JSONArray" -> {
                    // data 是数组：解包为数组字符串，Class 分支用 parseArray 解析
                    DebugLogUtils.logNet("FastJsonConverter", "unwrap: JSONArray extracted (for parseArray)")
                    return data.toString()
                }
                else -> {
                    DebugLogUtils.logNet("FastJsonConverter", "unwrap: not JSONObject (" + className + "), keep original")
                    return bodyString
                }
            }
        } catch (e: Exception) {
            DebugLogUtils.logNet("FastJsonConverter", "unwrap EXCEPTION: " + e.message)
            return bodyString
        }
    }

    /**
     * FastJSON 标准解析失败后，用反射从原始 JSON 中提取字段并注入到目标对象。
     *
     * 处理三种情况：
     * 1. data 是 JSONArray：提取数组部分，解析为列表，注入 target.data
     * 2. data 是 JSONObject：提取内层对象，解析为 WithdrawData，注入 target.data
     * 3. 无 data 字段（扁平 JSON）：直接从原始 JSON 提取各字段注入
     *
     * 当 R8 在 release 构建中移除了无参构造函数时（NoSuchMethodException），
     * 改用 FastJSON 原生 parseObject，不再依赖 Java 反射创建对象。
     *
     * @param originalBody 原始请求体 JSON 字符串
     * @param unwrappedBody unwrap 后的字符串（可能已被提取为数组或对象）
     * @param targetClass 目标类
     */
    @Suppress("UNCHECKED_CAST")
    private fun parseByReflection(originalBody: String, unwrappedBody: String, targetClass: Class<Any>): Any? {
        try {
            val originalJson = JSON.parseObject(originalBody) ?: return null

            // 1. 尝试找 targetClass 中名为 "data" 的字段
            val dataField = targetClass.declaredFields.firstOrNull { it.name == "data" }

            if (dataField != null) {
                val dataValue = originalJson.get("data")
                if (dataValue != null) {
                    val dataClassName = dataValue::class.java.name

                    // 情况1：data 是 JSONArray → 解析为 List<...> 并注入
                    if ("com.alibaba.fastjson.JSONArray" == dataClassName) {
                        val dataType = dataField.genericType as? ParameterizedType
                        // 正确提取 List 的元素类型，支持普通类、泛型内嵌类等
                        val elementType: Class<*>? = dataType?.actualTypeArguments?.firstOrNull()?.let { arg ->
                            when (arg) {
                                is Class<*> -> arg
                                is ParameterizedType -> arg.rawType as? Class<*>
                                is WildcardType -> {
                                    val bounds = arg.upperBounds
                                    if (bounds.isNotEmpty() && bounds[0] is Class<*>) bounds[0] as Class<*> else null
                                }
                                else -> null
                            }
                        }
                        if (elementType != null) {
                            val list = JSON.parseArray(dataValue.toString(), elementType)
                            if (list != null) {
                                // 尝试反射：R8 移除无参构造函数时会抛 NoSuchMethodException
                                try {
                                    val instance = targetClass.getDeclaredConstructor().newInstance()
                                    dataField.isAccessible = true
                                    dataField.set(instance, list)
                                    injectSiblingFields(instance, originalJson, targetClass)
                                    DebugLogUtils.logNet("FastJsonConverter", "fallback: array list injected, size=" + list.size)
                                    return instance
                                } catch (e: ReflectiveOperationException) {
                                    // R8 移除了构造函数，改用 FastJSON 原生解析整个对象
                                    DebugLogUtils.logNet("FastJsonConverter", "fallback: constructor stripped by R8, using native parseObject")
                                }
                                // 情况1 兜底：用 FastJSON 原生 parseObject 解析整个原始 JSON
                                val nativeResult = JSON.parseObject<Any>(originalBody, targetClass)
                                if (nativeResult != null) {
                                    DebugLogUtils.logNet("FastJsonConverter", "fallback: native parseObject result=OK")
                                    return nativeResult
                                }
                            }
                        }
                    }

                    // 情况2：data 是 JSONObject → 解析为 WithdrawData 等内层类并注入
                    if ("com.alibaba.fastjson.JSONObject" == dataClassName) {
                        val dataType = dataField.genericType
                        val innerClass = when (dataType) {
                            is Class<*> -> dataType
                            is ParameterizedType -> dataType.rawType as? Class<*>
                            else -> null
                        }
                        if (innerClass != null && !List::class.java.isAssignableFrom(innerClass)) {
                            val innerInstance = JSON.parseObject(dataValue.toString(), innerClass)
                            if (innerInstance != null) {
                                try {
                                    val instance = targetClass.getDeclaredConstructor().newInstance()
                                    dataField.isAccessible = true
                                    dataField.set(instance, innerInstance)
                                    injectSiblingFields(instance, originalJson, targetClass)
                                    DebugLogUtils.logNet("FastJsonConverter", "fallback: inner object injected")
                                    return instance
                                } catch (e: ReflectiveOperationException) {
                                    DebugLogUtils.logNet("FastJsonConverter", "fallback: constructor stripped by R8, using native parseObject")
                                }
                                // 情况2 兜底
                                val nativeResult = JSON.parseObject<Any>(originalBody, targetClass)
                                if (nativeResult != null) {
                                    DebugLogUtils.logNet("FastJsonConverter", "fallback: native parseObject result=OK")
                                    return nativeResult
                                }
                            }
                        }
                    }
                }
            }

            // 情况3：扁平 JSON（如 BalanceRsp）
            try {
                val instance = targetClass.getDeclaredConstructor().newInstance()
                injectSiblingFields(instance, originalJson, targetClass)
                DebugLogUtils.logNet("FastJsonConverter", "fallback: flat fields injected")
                return instance
            } catch (e: ReflectiveOperationException) {
                // R8 移除构造函数，改用 FastJSON 原生解析
                DebugLogUtils.logNet("FastJsonConverter", "fallback: constructor stripped by R8, using native parseObject")
            }
            // 情况3 兜底
            val nativeResult = JSON.parseObject<Any>(originalBody, targetClass)
            if (nativeResult != null) {
                DebugLogUtils.logNet("FastJsonConverter", "fallback: native parseObject result=OK")
                return nativeResult
            }
            return null
        } catch (e: Exception) {
            DebugLogUtils.logNet("FastJsonConverter", "parseByReflection EXCEPTION: " + e.message)
            return null
        }
    }

    /**
     * 从 outerJson 中注入外层字段（unwrap 后丢失的 exist、status 等）到已解析的实例中。
     * 不注入 data 字段，避免覆盖已解析好的内层对象。
     */
    private fun injectSiblingFieldsFromOuter(instance: Any, outerJsonString: String, targetClass: Class<Any>) {
        try {
            val outerJson = JSON.parseObject(outerJsonString) ?: return
            // 注入 sibling 字段（exist、status 等）
            injectSiblingFields(instance, outerJson, targetClass)
            // 如果实例的 data 字段为 null，但 outerJson 中存在 data 字段，说明是外层解包情况（如 SearchUserEntity）。
            // 此时需要解析并赋值 data 字段。
            injectDataField(instance, outerJson, targetClass)
        } catch (e: Exception) {
            DebugLogUtils.logNet("FastJsonConverter", "injectSiblingFieldsFromOuter EXCEPTION: " + e.message)
        }
    }

    /**
     * 解析 outerJson 中的 data 字段（JSONObject）并赋值给实例的 data 字段。
     * 仅在实例的 data 字段为 null 时处理，避免覆盖已解析好的内层对象。
     */
    private fun injectDataField(instance: Any, outerJson: JSONObject, targetClass: Class<Any>) {
        try {
            val dataField = targetClass.declaredFields.find { it.name == "data" } ?: return
            dataField.isAccessible = true
            if (dataField.get(instance) != null) return
            if (!outerJson.containsKey("data")) return
            val dataValue = outerJson.get("data") ?: return
            if (dataValue !is JSONObject) return
            val dataClass = dataField.type
            if (dataClass == Any::class.java || dataClass == Object::class.java) return
            val parsedData = JSON.parseObject(dataValue.toString(), dataClass)
            if (parsedData != null) {
                dataField.set(instance, parsedData)
                DebugLogUtils.logNet("FastJsonConverter", "injectDataField: data assigned, class=" + dataClass.name)
            }
        } catch (e: Exception) {
            DebugLogUtils.logNet("FastJsonConverter", "injectDataField EXCEPTION: " + e.message)
        }
    }

    /**
     * 将 originalJson 中的字段注入到 instance 中（优先使用 @JSONField 注解的 name，否则用字段名）
     */
    private fun injectSiblingFields(instance: Any, originalJson: JSONObject, targetClass: Class<Any>) {
        for (field in targetClass.declaredFields) {
            try {
                field.isAccessible = true
                // Skip data field (parsed separately by the caller).
                // For reference types: skip if already populated (don't overwrite nested objects).
                // For primitive types (int, long, boolean, etc.): always inject — their default
                // values (0, false) are meaningless and must be overwritten with actual JSON values.
                if (field.name != "data" && !field.type.isPrimitive && field.get(instance) != null) continue

                // 优先使用 @JSONField 注解指定的 JSON 字段名，否则用 Java 字段名
                val jsonKey = field.getJSONFieldName() ?: field.name
                val value = originalJson.get(jsonKey)
                if (value != null) {
                    // 处理 FastJSON 特殊类型 → Java 基础类型
                    val javaValue = convertFastJsonValue(value, field.type)
                    field.set(instance, javaValue)
                }
            } catch (e: Exception) {
                // 单个字段注入失败不影响其他字段
            }
        }
    }

    /**
     * 读取字段上的 @JSONField(name = "...") 注解值
     */
    private fun java.lang.reflect.Field.getJSONFieldName(): String? {
        return try {
            val annotation = this.getAnnotation(com.alibaba.fastjson.annotation.JSONField::class.java)
            if (annotation != null && annotation.name.isNotEmpty()) annotation.name else null
        } catch (e: Exception) {
            null
        }
    }

    /**
     * 将 FastJSON 的 JSON 类型值转换为 Java 基础类型
     */
    private fun convertFastJsonValue(value: Any, targetType: Class<*>): Any? {
        return when {
            value is Number && (targetType == Int::class.javaPrimitiveType || targetType == Integer::class.java) ->
                value.toInt()
            value is Number && (targetType == Long::class.javaPrimitiveType || targetType == Long::class.java) ->
                value.toLong()
            value is Number && (targetType == Double::class.javaPrimitiveType || targetType == Double::class.java) ->
                value.toDouble()
            value is Number && (targetType == Float::class.javaPrimitiveType || targetType == Float::class.java) ->
                value.toFloat()
            value is Number && (targetType == Boolean::class.javaPrimitiveType || targetType == Boolean::class.java) ->
                value.toInt() != 0
            else -> value
        }
    }

    /**
     * 从 ParameterizedType 中提取第一个类型参数
     */
    private fun extractFirstTypeArgument(paramType: ParameterizedType): Type? {
        val typeArgs = paramType.actualTypeArguments
        if (typeArgs.isEmpty()) return null
        var firstArg = typeArgs[0]
        if (firstArg is WildcardType) {
            val upperBounds = firstArg.upperBounds
            if (upperBounds.isNotEmpty()) {
                firstArg = upperBounds[0]
            }
        }
        // 返回 Class<*>（如 BankInfo.class）或 ParameterizedType 的 rawType（如 List.class）
        return when (firstArg) {
            is Class<*> -> firstArg
            is ParameterizedType -> firstArg.rawType
            else -> null
        }
    }
}
