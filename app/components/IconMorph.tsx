import Skull from "~/assets/img/skull-solid-full.svg?react"
import Down from "~/assets/img/person-arrow-down-to-line-solid.svg?react"

interface IconMorphProp {
    type?: string
}

export default function IconMorph (prop: Readonly<IconMorphProp>) {


    if (prop.type === "skull") {
        return <Skull />
    }
    if (prop.type === "down") {
        return <Down />
    }


    return (<></>)

}